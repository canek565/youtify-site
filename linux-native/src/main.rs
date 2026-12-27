mod queue;
mod track_menu;
mod removal;
mod editor;
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    io::{BufRead, BufReader, Write},
    path::{Path, PathBuf},
    process::{Child, ChildStdin, Command, Stdio},
    sync::{atomic::{AtomicU64, Ordering}, Arc, Mutex},
    time::Duration,
};
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder};
use tokio::sync::oneshot;

#[path = "../scripts/audio-stream.rs"]
mod audio_stream;
use audio_stream::{catalog_http, local_storage};
#[path = "../scripts/protected-storage.rs"]
mod protected_storage;
#[path = "../scripts/account-operations.rs"]
mod account_operations;
#[path = "../scripts/deezer-catalog.rs"]
mod deezer_catalog;
#[path = "../scripts/spotify-catalog.rs"]
mod spotify_catalog;
#[path = "../scripts/lyrics-catalog.rs"]
mod lyrics_catalog;
#[path = "../scripts/soundcloud-catalog.rs"]
mod soundcloud_catalog;

type Reply = Result<Value, String>;
type Pending = Arc<Mutex<HashMap<u64, oneshot::Sender<Reply>>>>;

#[derive(Clone)]
struct Backend {
    input: Arc<Mutex<ChildStdin>>,
    pending: Pending,
    next_id: Arc<AtomicU64>,
    child: Arc<Mutex<Child>>,
}

impl Backend {
    fn start(app: AppHandle, launcher: &Path, directory: &Path) -> Result<Self, Box<dyn std::error::Error>> {
        let mut child = Command::new("node")
            .arg(directory.join("runtime/desktop.cjs"))
            .env("YOUTIFY_APP_PATH", directory.join("runtime"))
            .env("YOUTIFY_LAUNCHER", launcher)
            .env("YOUTIFY_NATIVE_PID", std::process::id().to_string())
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::inherit())
            .spawn()?;
        let input = Arc::new(Mutex::new(child.stdin.take().expect("piped stdin")));
        let output = child.stdout.take().expect("piped stdout");
        let backend = Self {
            input,
            child: Arc::new(Mutex::new(child)),
            pending: Arc::new(Mutex::new(HashMap::new())),
            next_id: Arc::new(AtomicU64::new(1)),
        };
        let reader = backend.clone();
        std::thread::spawn(move || {
            for line in BufReader::new(output).lines().map_while(Result::ok) {
                if let Ok(message) = serde_json::from_str(&line) {
                    reader.receive(&app, message);
                }
            }
            for (_, reply) in reader.pending.lock().expect("pending calls").drain() {
                let _ = reply.send(Err("Youtify audio service stopped".into()));
            }
        });
        Ok(backend)
    }

    fn send(&self, message: &Value) -> Result<(), String> {
        let mut bytes=serde_json::to_vec(message).map_err(|err|err.to_string())?;
        let mut input = self.input.lock().map_err(|err| err.to_string())?;
        bytes.push(10); input.write_all(&bytes).map_err(|err| err.to_string())
    }

    fn receive(&self, app: &AppHandle, mut message: Value) {
        let id = message["id"].as_u64();
        match message["type"].as_str() {
            Some("reply") => {
                if let Some(reply) = id.and_then(|id| self.pending.lock().ok()?.remove(&id)) {
                    let result = match message["error"].as_str() {
                        Some(error) => Err(error.to_string()),
                        None => Ok(message["value"].take()),
                    };
                    let _ = reply.send(result);
                }
            }
            Some("event") => {
                let event = match message["name"].as_str() {
                    Some("sync:updated") => "sync-updated",
                    Some("discord:status") => "discord-status",
                    Some("update:progress") => "update-progress",
                    _ => return,
                };
                let _ = app.emit(event, &message["value"]);
            }
            Some("host") => {
                if let Some(id) = id {
                    let connection = self.clone();
                    let app = app.clone();
                    std::thread::spawn(move || {
                        let reply = match handle_host(&app, &message) {
                            Ok(value) => json!({"type":"hostReply","id":id,"value":value}),
                            Err(error) => json!({"type":"hostReply","id":id,"error":error}),
                        };
                        let _ = connection.send(&reply);
                    });
                }
            }
            _ => {}
        }
    }

    async fn invoke(&self, name: String, args: Vec<Value>) -> Reply {
        let id = self.next_id.fetch_add(1, Ordering::Relaxed);
        let (send, receive) = oneshot::channel();
        self.pending.lock().map_err(|err| err.to_string())?.insert(id, send);
        let call = self.send(&json!({"type":"invoke","id":id,"name":name,"args":args}));
        let answer = match call {
            Ok(()) => match tokio::time::timeout(Duration::from_secs(180), receive).await {
                Ok(Ok(answer)) => answer,
                _ => Err("Youtify operation did not finish".into()),
            },
            Err(error) => Err(error),
        };
        self.pending.lock().map_err(|err| err.to_string())?.remove(&id);
        answer
    }
}

fn handle_host(app: &AppHandle, message: &Value) -> Reply {
    let value = &message["value"];
    match message["name"].as_str() {
        Some("openFile" | "openAudioFile") => {
            let dialog = rfd::FileDialog::new().set_title(value.as_str().unwrap_or("Открыть файл"));
            let file = if message["name"] == "openAudioFile" {
                dialog.add_filter("Audio", &["mp3", "wav", "flac", "ogg", "opus", "m4a", "aac", "wma", "webm", "aiff"])
            } else {
                dialog.add_filter("JSON", &["json"])
            }.pick_file();
            Ok(match file {
                Some(path) => json!({"canceled":false,"filePaths":[path]}),
                None => json!({"canceled":true,"filePaths":[]}),
            })
        }
        Some("chooseProfileFolder") => Ok(json!(rfd::FileDialog::new()
            .set_title(value.as_str().unwrap_or("Сохранить профиль"))
            .pick_folder())),
        Some("openUrl") => {
            let url = value.as_str().ok_or("Invalid URL")?;
            let parsed = tauri::Url::parse(url).map_err(|err| err.to_string())?;
            if !matches!(parsed.scheme(), "http" | "https") {
                return Err("Unsupported URL scheme".into());
            }
            Command::new("xdg-open").arg(parsed.as_str()).spawn().map_err(|err| err.to_string())?;
            Ok(Value::Null)
        }
        Some("setZoom") => {
            let zoom = value.as_f64().ok_or("Invalid zoom")?;
            let window = app.get_webview_window("main").ok_or("Window closed")?;
            window.set_zoom((zoom / 100.0).clamp(0.5, 2.0)).map_err(|err| err.to_string())?;
            Ok(Value::Null)
        }
        Some("quitForUpdate") => {
            app.exit(0);
            Ok(Value::Null)
        }
        _ => Err("Unknown platform action".into()),
    }
}

#[tauri::command]
async fn invoke_backend(window: tauri::WebviewWindow, backend: State<'_, Backend>, name: String, args: Vec<Value>) -> Reply {
    if window.label() != "main" {
        return Err("Unsupported Youtify window".into());
    }
    backend.invoke(name, args).await
}

fn executable_directory() -> std::io::Result<PathBuf> {
    let exe = std::env::current_exe()?;
    Ok(exe.parent().expect("executable directory").to_path_buf())
}

fn is_local_document(url: &tauri::Url) -> bool {
    url.scheme() == "tauri" && url.host_str() == Some("localhost")
        && matches!(url.path(), "" | "/" | "/index.html")
}

fn is_clip_embed(url: &tauri::Url) -> bool {
    if url.scheme()=="https" && url.host_str()==Some("youtify-site.vercel.app")
        && url.port().is_none() && url.username().is_empty() && url.password().is_none()
        && url.path()=="/linux-video" && url.query().is_none() {
        return true;
    }
    url.scheme() == "https" && url.host_str() == Some("www.youtube-nocookie.com")
        && url.port().is_none() && url.username().is_empty() && url.password().is_none()
        && url.path().strip_prefix("/embed/").is_some_and(|id| id.len() == 11
            && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-'))
}

fn is_soundcloud_widget(url: &tauri::Url) -> bool {
    if url.scheme() != "https" || url.host_str() != Some("w.soundcloud.com")
        || url.path() != "/player/" || !url.username().is_empty() || url.password().is_some()
        || url.port().is_some() {
        return false;
    }
    let Some((_, value)) = url.query_pairs().find(|(name, _)| name == "url") else {
        return false;
    };
    let Ok(track) = tauri::Url::parse(&value) else { return false };
    track.scheme() == "https" && track.host_str() == Some("soundcloud.com")
        && track.username().is_empty() && track.password().is_none() && track.port().is_none()
        && track.query().is_none() && track.fragment().is_none()
        && track.path_segments().is_some_and(|segments| {
            let slugs: Vec<_> = segments.collect();
            slugs.len() == 2 && slugs.iter().all(|slug| {
                !slug.is_empty() && slug.bytes().all(|byte| byte.is_ascii_alphanumeric() || byte == b'-' || byte == b'_')
            })
        })
}

#[derive(Default)]
struct ClipWindow(std::sync::Mutex<bool>);

#[tauri::command]
async fn clip_screen(window: tauri::WebviewWindow, state: State<'_,ClipWindow>, expanded: bool)->Result<(),String>{
    if window.label()!="main" {return Err("Unknown window".into())}
    let mut owned=state.inner().0.lock().map_err(|_|"Fullscreen unavailable".to_string())?;
    if expanded {
        if !window.is_fullscreen().map_err(|e|e.to_string())? {
            window.set_fullscreen(true).map_err(|e|e.to_string())?;
            *owned=true;
        }
    } else if *owned {
        window.set_fullscreen(false).map_err(|e|e.to_string())?;
        *owned=false;
    }
    Ok(())
}

fn main() {
    match std::env::args_os().nth(1).as_deref().and_then(std::ffi::OsStr::to_str) {
        Some("--audio-stream") => return audio_stream::run(),
        Some("--youtube-http") => return audio_stream::youtube_http::run(),
        Some("--transcribe") => return audio_stream::transcription::run(),
        Some("--export-mp3") => return audio_stream::mp3_export::run(),
        Some("--export-profile") => return audio_stream::profile_export::run(),
        Some("--import-profile") => return audio_stream::profile_export::import(),
        Some("--config-read") => return audio_stream::settings::run(false),
        Some("--config-write") => return audio_stream::settings::run(true),
        Some("--storage-read") => return audio_stream::local_storage::run(false),
        Some("--storage-write") => return audio_stream::local_storage::run(true),
        Some("--account-operation") => return account_operations::run(),
        Some("--deezer-catalog") => return deezer_catalog::run(),
        Some("--spotify-catalog") => return spotify_catalog::run(),
        Some("--lyrics-catalog") => return lyrics_catalog::run(),
        Some("--soundcloud-catalog") => return soundcloud_catalog::run(),
        Some(action @ ("--protected-read" | "--protected-write" | "--sync-read" | "--sync-write")) =>
            return protected_storage::run(action),
        _ => {}
    }
    // Match the desktop file on Wayland regardless of the architecture suffix.
    webkit2gtk::glib::set_prgname(Some("youtify-linux"));
    let app = tauri::Builder::default()
        .manage(ClipWindow::default())
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .setup(|app| {
            let directory = executable_directory()?;
            let launcher = directory.parent().expect("release directory").join("youtify-linux.sh");
            let backend = Backend::start(app.handle().clone(), &launcher, &directory)?;
            app.manage(backend);
            let builder = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Youtify")
                .window_classname("youtify-linux")
                .inner_size(1250.0, 800.0)
                .on_navigation(|url| {
                    #[cfg(feature = "gui-smoke")]
                    eprintln!("WebKit navigation: {url}");
                    is_local_document(url) || is_soundcloud_widget(url) || is_clip_embed(url)
                })
                .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny);
            #[cfg(feature = "gui-smoke")]
            let builder = builder.on_page_load(|webview, payload| {
                eprintln!("WebKit page event: {:?}, {}", payload.event(), payload.url());
                if matches!(payload.event(), tauri::webview::PageLoadEvent::Finished) {
                    if let Ok(url) = std::env::var("YOUTIFY_TEST_AUDIO") {
                        let expected_version = std::env::var("YOUTIFY_TEST_VERSION")
                            .unwrap_or_else(|_| env!("CARGO_PKG_VERSION").to_owned());
                        let script = format!(
                            "window.__youtifyTestAudio = {};\nwindow.__youtifyTestVersion = {:?};\nwindow.__youtifyTestWidget = {:?};\n{}",
                            serde_json::to_string(&url).expect("serialize test URL"),
                            expected_version,
                            std::env::var("YOUTIFY_TEST_WIDGET").unwrap_or_default(),
                            include_str!("../scripts/smoke-window.js")
                        );
                        let _ = webview.eval(script);
                    }
                }
            });
            let window = builder.build()?;
            if let Some(icon) = app.default_window_icon() {
                window.set_icon(icon.clone())?;
            }
            #[cfg(target_os = "linux")]
            window.with_webview(|webview| {
                use webkit2gtk::{glib::prelude::Cast, PolicyDecisionExt, PolicyDecisionType, ResponsePolicyDecision,
                    ResponsePolicyDecisionExt, SettingsExt, URIRequestExt, WebViewExt};
                let inner = webview.inner();
                if let Some(settings) = WebViewExt::settings(&inner) {
                    settings.set_media_playback_requires_user_gesture(false);
                }
                inner.connect_decide_policy(|_, decision, kind| {
                    if kind != PolicyDecisionType::Response { return false; }
                    let Some(response) = decision.downcast_ref::<ResponsePolicyDecision>() else { return false };
                    if !response.is_main_frame_main_resource() { return false; }
                    let local = response.request().and_then(|request| request.uri())
                        .and_then(|uri| tauri::Url::parse(&uri).ok()).is_some_and(|url| is_local_document(&url));
                    if local { return false; }
                    decision.ignore();
                    true
                });
            })?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![invoke_backend, queue::show_queue, track_menu::track_actions, removal::confirm_removal, editor::playlist_editor, clip_screen])
        .build(tauri::generate_context!())
        .expect("could not initialize Youtify");
    app.run(|app, event| {
        if matches!(event, tauri::RunEvent::Exit) {
            if let Some(backend) = app.try_state::<Backend>() {
                if let Ok(mut child) = backend.child.lock() {
                    let _ = child.kill();
                    let _ = child.wait();
                }
            }
        }
    });
}
