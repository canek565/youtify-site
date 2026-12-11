use std::{
    env, fs, io,
    io::{Read, Seek, SeekFrom},
    path::{Path, PathBuf},
    process::Command,
};

const MAX_AUDIO_BYTES: u64 = 512 * 1024 * 1024;

struct Staging(PathBuf);

impl Drop for Staging {
    fn drop(&mut self) {
        let _ = fs::remove_file(self.0.join("audio.mp3"));
        let _ = fs::remove_dir(&self.0);
    }
}

fn stage(directory: &Path) -> io::Result<Staging> {
    for suffix in 0..1000 {
        let path = directory.join(format!(".youtify-mp3-{}-{suffix}", std::process::id()));
        match fs::create_dir(&path) {
            Ok(()) => return Ok(Staging(path)),
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => continue,
            Err(error) => return Err(error),
        }
    }
    Err(io::ErrorKind::AlreadyExists.into())
}

fn stem(title: &str) -> String {
    let clean: String = title.chars().take(80).map(|c| {
        if c.is_control() || "<>:\"/\\|?*".contains(c) { '_' } else { c }
    }).collect();
    let clean = clean.trim_matches([' ', '.']);
    let first = clean.split('.').next().unwrap_or("").to_ascii_uppercase();
    let reserved = matches!(first.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || ["COM", "LPT"].iter().any(|prefix| {
            first.strip_prefix(prefix).is_some_and(|rest| {
                rest.chars().count() == 1 && "0123456789¹²³".contains(rest)
            })
        });
    if clean.is_empty() { "Youtify".into() }
    else if reserved { format!("Youtify {clean}") }
    else { clean.into() }
}

fn frame_length(header: &[u8]) -> Option<u64> {
    if header.len() < 4 || header[0] != 0xff || header[1] & 0xe6 != 0xe2 {
        return None;
    }
    let version = (header[1] >> 3) & 3;
    let rates = [44100, 48000, 32000];
    let sample_rate = *rates.get(((header[2] >> 2) & 3) as usize)?;
    let index = (header[2] >> 4) as usize;
    let bitrate = match version {
        3 => *[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320].get(index)?,
        0 | 2 => *[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160].get(index)?,
        _ => return None,
    };
    if bitrate == 0 { return None; }
    let factor = if version == 0 { 288000 } else { 144000 };
    Some(factor * bitrate / sample_rate + u64::from((header[2] >> 1) & 1))
}

fn is_mp3(path: &Path) -> io::Result<bool> {
    let mut file = fs::File::open(path)?;
    let mut header = [0; 10];
    if file.read(&mut header)? < 10 { return Ok(false); }
    let mut start = 0;
    if header.starts_with(b"ID3") && header[6..].iter().all(|&byte| byte < 128) {
        start = 10 + header[6..].iter().fold(0_u64, |size, &byte| size * 128 + u64::from(byte));
        if header[5] & 0x10 != 0 { start += 10; }
        file.seek(SeekFrom::Start(start))?;
        if file.read(&mut header)? < 10 { return Ok(false); }
    }
    let Some(length) = frame_length(&header) else { return Ok(false) };
    file.seek(SeekFrom::Start(start + length))?;
    let mut next = [0; 4];
    Ok(file.read_exact(&mut next).is_ok() && frame_length(&next).is_some())
}

fn encode(input: &Path, output: &Path) -> Result<(), String> {
    if is_mp3(input).map_err(|error| error.to_string())? {
        fs::copy(input, output).map_err(|error| error.to_string())?;
        return Ok(());
    }
    let executable = env::var_os("YOUTIFY_FFMPEG").unwrap_or_else(|| "ffmpeg".into());
    let mut command = Command::new(executable);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000);
    }
    let status = command.args(["-nostdin", "-v", "error", "-i"])
        .arg(input).args(["-map", "0:a:0", "-c:a", "libmp3lame", "-q:a", "2", "-f", "mp3"])
        .arg(output).status().map_err(|error| {
            if error.kind() == io::ErrorKind::NotFound { "encoder_missing".into() }
            else { error.to_string() }
        })?;
    if !status.success() || !is_mp3(output).unwrap_or(false) { return Err("invalid_audio".into()); }
    Ok(())
}

fn export(input: &Path, directory: &Path, title: &str) -> Result<String, String> {
    let meta = fs::metadata(input).map_err(|error| error.to_string())?;
    if !input.is_absolute() || !directory.is_absolute() || !meta.is_file()
        || meta.len() == 0 || meta.len() > MAX_AUDIO_BYTES {
        return Err("invalid_audio".into());
    }
    let staging = stage(directory).map_err(|error| error.to_string())?;
    let output = staging.0.join("audio.mp3");
    encode(input, &output)?;
    let stem = stem(title);
    for suffix in 0..1000 {
        let name = if suffix == 0 { format!("{stem}.mp3") } else { format!("{stem} ({suffix}).mp3") };
        let destination = directory.join(&name);
        match fs::hard_link(&output, &destination) {
            Ok(()) => return Ok(name),
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => continue,
            Err(_) => {}
        }
        let mut source = fs::File::open(&output).map_err(|error| error.to_string())?;
        match fs::OpenOptions::new().write(true).create_new(true).open(&destination) {
            Ok(mut file) => {
                if let Err(error) = io::copy(&mut source, &mut file).and_then(|_| file.sync_all()) {
                    drop(file);
                    let _ = fs::remove_file(destination);
                    return Err(error.to_string());
                }
                return Ok(name);
            }
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => continue,
            Err(error) => return Err(error.to_string()),
        }
    }
    Err("filename_exhausted".into())
}

pub fn run() {
    let args: Vec<_> = env::args_os().skip(2).collect();
    let result = match args.as_slice() {
        [input, directory, title] => export(Path::new(input), Path::new(directory), &title.to_string_lossy()),
        _ => Err("invalid_arguments".into()),
    };
    match result {
        Ok(name) => println!("{name}"),
        Err(error) => { eprintln!("{error}"); std::process::exit(1); }
    }
}
