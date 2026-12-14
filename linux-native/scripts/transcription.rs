use serde_json::{json, Value};
use std::{
    env, ffi::OsString, fs,
    io::{self, Read},
    path::{Path, PathBuf},
    process::{Command, Stdio},
    thread, time::{Duration, Instant},
};

const MAX_SRT: u64 = 4 * 1024 * 1024;

fn timestamp(raw: &str) -> Option<u64> {
    let (clock, ms) = raw.split_once([',', '.'])?;
    let mut fields = clock.split(':');
    let hours = fields.next()?;
    let minutes = fields.next()?;
    let seconds = fields.next()?;
    if fields.next().is_some() || minutes.len()!=2 || seconds.len()!=2 || ms.len()!=3 ||
        ![hours, minutes, seconds, ms].iter().all(|v| v.bytes().all(|c| c.is_ascii_digit())) {
        return None;
    }
    let h = hours.parse::<u32>().ok()? as u64;
    let m = minutes.parse::<u64>().ok()?;
    let s = seconds.parse::<u64>().ok()?;
    if m >= 60 || s >= 60 { return None; }
    Some(((h*60 + m)*60 + s)*1000 + ms.parse::<u64>().ok()?)
}

fn parse_srt(text: &str) -> Vec<Value> {
    let mut lines = Vec::new();
    let mut last = 0;
    let normalized = text.trim_start_matches('\u{feff}').replace("\r\n","\n").replace('\r',"\n");
    let rows: Vec<_> = normalized.lines().map(str::trim).collect();
    for block in rows.split(|s| s.is_empty()) {
        let mut iter = block.iter().copied();
        let Some(first) = iter.next() else {continue};
        let timing = if first.bytes().all(|b| b.is_ascii_digit()) {
            iter.next().unwrap_or("")
        } else {first};
        let Some((a,b)) = timing.split_once("-->") else {continue};
        let Some(start) = timestamp(a.trim()) else {continue};
        if start < last {continue}
        let words = iter.flat_map(str::split_whitespace).collect::<Vec<_>>().join(" ");
        if words.is_empty() || (words.starts_with('[') && words.find(']') == Some(words.len()-1)) {continue}
        let mut row = json!({"time": start as f64/1000.0, "text": words});
        if let Some(end) = b.split_whitespace().next().and_then(timestamp).filter(|end| *end>start) {
            row["end"] = json!(end as f64/1000.0);
        }
        lines.push(row);
        last = start;
    }
    lines
}

fn execute(command: &mut Command, seconds: u64) -> io::Result<()> {
    #[cfg(windows)]
    std::os::windows::process::CommandExt::creation_flags(command,0x08000000);
    let mut child=command.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn()?;
    let deadline=Instant::now()+Duration::from_secs(seconds);
    loop {
        match child.try_wait() {
            Ok(Some(status)) if status.success()=>return Ok(()),
            Ok(Some(_))=>return Err(io::Error::other("tool failed")),
            Ok(None) if Instant::now()<deadline=>thread::sleep(Duration::from_millis(40)),
            _=>{
                let _=child.kill();
                let _=child.wait();
                return Err(io::ErrorKind::TimedOut.into());
            }
        }
    }
}

fn setting(key:&str)->Option<OsString>{
    env::var_os(key).filter(|v|!v.is_empty())
}

struct Tools { ffmpeg: OsString, whisper: OsString, model: Option<OsString> }
impl Tools {
    fn load()->Self {
        let model = setting("YOUTIFY_WHISPER_MODEL");
        let whisper = setting("YOUTIFY_WHISPER").unwrap_or_else(||if model.is_some() {"whisper-cli".into()} else {"whisper".into()});
        Self {ffmpeg: setting("YOUTIFY_FFMPEG").unwrap_or_else(||"ffmpeg".into()),whisper,model}
    }
    fn check(&self)->io::Result<()> {
        if let Some(path)=&self.model {fs::File::open(path)?;}
        execute(Command::new(&self.ffmpeg).arg("-version"),20)?;
        execute(Command::new(&self.whisper).arg("--help"),20)
    }
    fn recognize(&self, dir:&Path, ext:&str)->io::Result<Vec<Value>> {
        let format=match ext {
            "webm"=>"matroska","m4a"=>"mov","ogg"=>"ogg","mp3"=>"mp3","aac"=>"aac",
            _=>return Err(io::ErrorKind::InvalidInput.into())
        };
        let source=dir.join("source");
        let wav=dir.join("voice.wav");
        let srt=dir.join("voice.srt");
        if !dir.is_absolute() || !dir.file_name().and_then(|name|name.to_str()).is_some_and(|s|s.starts_with("youtify-lyrics-"))
            || !source.symlink_metadata()?.is_file() || wav.try_exists()? || srt.try_exists()? {
            return Err(io::ErrorKind::InvalidInput.into());
        }
        execute(Command::new(&self.ffmpeg)
            .args(["-nostdin","-n","-v","error","-protocol_whitelist","file","-f",format,"-i"]).arg(source)
            .args(["-t","1200","-vn","-ar","16000","-ac","1","-c:a","pcm_s16le"]).arg(&wav),90)?;
        let mut cli=Command::new(&self.whisper);
        if let Some(model)=&self.model {
            cli.arg("-m").arg(model).args(["-l","auto","-osrt","-of"]).arg(dir.join("voice")).arg("-f").arg(wav);
        } else {
            cli.arg(wav).args(["--model","base","--task","transcribe","--output_format","srt","--output_dir"])
                .arg(dir).args(["--verbose","False","--fp16","False"]);
        }
        execute(&mut cli,1200)?;
        read_srt(fs::File::open(srt)?)
    }
}

fn read_srt(input:impl Read)->io::Result<Vec<Value>>{
    let mut text=String::new();
    input.take(MAX_SRT+1).read_to_string(&mut text)?;
    if text.len() as u64>MAX_SRT {return Err(io::ErrorKind::InvalidData.into())}
    Ok(parse_srt(&text))
}

pub fn run(){
    let args:Vec<_>=env::args_os().skip(2).collect();
    let tools=Tools::load();
    let result=match args.as_slice(){
        [mode] if mode=="check"=>json!({"status":if tools.check().is_ok() {"ready"} else {"tools"}}),
        [mode] if mode=="parse"=>json!(read_srt(io::stdin().lock()).unwrap_or_default()),
        [mode,dir,ext] if mode=="recognize"=>match tools.recognize(&PathBuf::from(dir),&ext.to_string_lossy()) {
            Ok(lines) if !lines.is_empty()=>json!({"status":"synced","automatic":true,"lines":lines}),
            _=>json!({"status":"failed"})
        },
        _=>json!({"status":"failed"})
    };
    let _=serde_json::to_writer(io::stdout().lock(),&result);
}
