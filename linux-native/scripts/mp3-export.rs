use std::{
    env, fs, io,
    io::{Read, Seek, SeekFrom, Write},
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
    let mut end = clean.len().min(220);
    while !clean.is_char_boundary(end) { end -= 1; }
    let clean = clean[..end].trim_matches([' ', '.']);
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

fn export(input: &Path, directory: &Path, title: &str, original: Option<&str>) -> Result<String, String> {
    let meta = fs::metadata(input).map_err(|error| error.to_string())?;
    if !input.is_absolute() || !directory.is_absolute() || !meta.is_file()
        || meta.len() == 0 || meta.len() > MAX_AUDIO_BYTES {
        return Err("invalid_audio".into());
    }
    if let Some(ext) = original {
        if !matches!(ext,"mp3"|"m4a"|"webm"|"ogg"|"aac") { return Err("invalid_audio".into()); }
        return publish(input,directory,&format!("_{}",stem(title)),ext);
    }
    let staging = stage(directory).map_err(|error| error.to_string())?;
    let output = staging.0.join("audio.mp3");
    encode(input, &output)?;
    publish(&output,directory,&stem(title),"mp3")
}

fn publish(output: &Path, directory: &Path, stem: &str, ext: &str) -> Result<String,String> {
    for suffix in 0..1000 {
        let name = if suffix == 0 { format!("{stem}.{ext}") } else { format!("{stem} ({suffix}).{ext}") };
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

const SPAN: u64 = 256 * 1024;
const INVALID: &str = "unavailable";

fn audio_type(mime: &str) -> Result<&'static str, &'static str> {
    match mime.split(';').next().unwrap_or("").trim().to_ascii_lowercase().as_str() {
        "audio/mpeg" => Ok("mp3"),
        "audio/mp4"|"audio/x-m4a" => Ok("m4a"),
        "audio/webm" => Ok("webm"),
        "audio/ogg" => Ok("ogg"),
        "audio/aac" => Ok("aac"),
        _ => Err(INVALID),
    }
}

fn number(text: &str) -> Result<u64,&'static str> {
    if !text.bytes().all(|b| b.is_ascii_digit()) { return Err(INVALID); }
    text.parse().map_err(|_| INVALID)
}

fn frame_size(input: &mut impl Read) -> Result<u64,&'static str> {
    let mut bytes = [0;4];
    input.read_exact(&mut bytes).map_err(|_| INVALID)?;
    Ok(u32::from_be_bytes(bytes) as u64)
}

// Each response starts with a length-prefixed header and ends with a zero-size frame.
fn receive_body(input: &mut impl Read, file: &mut impl Write, expected: Option<u64>) -> Result<(), &'static str> {
    let limit = expected.unwrap_or(MAX_AUDIO_BYTES);
    if limit == 0 || limit > MAX_AUDIO_BYTES { return Err(INVALID); }
    let mut count = 0;
    loop {
        let size = frame_size(input)?;
        if size == 0 { break; }
        if size > limit-count { return Err(INVALID); }
        let copied = io::copy(&mut input.take(size),file).map_err(|_| "write_failed")?;
        if copied != size { return Err(INVALID); }
        count += size;
    }
    if count == 0 || expected.is_some_and(|length| count != length) { return Err(INVALID); }
    Ok(())
}

#[derive(Default)]
struct Transfer {
    total: Option<u64>,
    format: Option<&'static str>,
    offset: u64,
}

impl Transfer {
    fn batch(&self) -> Vec<(u64,u64)> {
        let bound = self.total.unwrap_or(SPAN);
        (0..3).map(|i| self.offset + i*SPAN).take_while(|&n| n < bound)
            .map(|n| (n,(n+SPAN).min(bound)-1)).collect()
    }

    fn accept(&mut self, input: &mut impl Read, file: &mut impl Write) -> Result<(),&'static str> {
        let size = frame_size(input)?;
        if size > 4096 { return Err(INVALID); }
        let mut bytes = vec![0;size as usize];
        input.read_exact(&mut bytes).map_err(|_| INVALID)?;
        let fields: Vec<_> = std::str::from_utf8(&bytes).map_err(|_| INVALID)?.split('\n').collect();
        let [status,mime,range,length] = fields.as_slice() else { return Err(INVALID) };
        let format = audio_type(mime)?;
        if self.format.is_some_and(|old| old!=format) { return Err(INVALID); }
        self.format = Some(format);
        let length = (!length.is_empty()).then(|| number(length)).transpose()?;
        if *status == "200" && self.offset == 0 && range.is_empty() {
            receive_body(input,file,length)?;
            self.total = Some(0);
            return Ok(());
        }
        if *status != "206" { return Err(INVALID); }
        let (part,total) = range.strip_prefix("bytes ").and_then(|r|r.split_once('/')).ok_or(INVALID)?;
        let (start,end) = part.split_once('-').ok_or(INVALID)?;
        let total = number(total)?;
        if total <= self.offset || total > MAX_AUDIO_BYTES || self.total.is_some_and(|n| n!=total) {
            return Err(INVALID);
        }
        let next = (self.offset+SPAN).min(total);
        let expected = next-self.offset;
        if number(start)?!=self.offset || number(end)?!=next-1 || length.is_some_and(|n| n!=expected) {
            return Err(INVALID);
        }
        receive_body(input,file,Some(expected))?;
        self.offset = next;
        self.total = Some(total);
        Ok(())
    }
}

fn assemble(path: &Path, original: bool) -> Result<String,String> {
    if !path.is_absolute() { return Err(INVALID.into()); }
    let mut options = fs::OpenOptions::new();
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut options,0o600);
    let mut file = options.write(true).create_new(true).open(path).map_err(|e| e.to_string())?;
    let mut input = io::stdin().lock();
    let mut transfer = Transfer::default();
    let result = (|| -> Result<String,&'static str> {
        if original {
            println!("request original");
            io::stdout().flush().map_err(|_| INVALID)?;
            let size = frame_size(&mut input)?;
            if size > 32 { return Err(INVALID); }
            let mut header = vec![0;size as usize];
            input.read_exact(&mut header).map_err(|_| INVALID)?;
            let length = if size == 0 { None } else {
                Some(number(std::str::from_utf8(&header).map_err(|_| INVALID)?)?)
            };
            receive_body(&mut input,&mut file,length)?;
            file.sync_all().map_err(|_| "write_failed")?;
            return Ok("saved original".into());
        }
        while transfer.total != Some(transfer.offset) {
            let ranges = transfer.batch();
            let request = ranges.iter().map(|(a,b)|format!("bytes={a}-{b}")).collect::<Vec<_>>().join(",");
            println!("request {request}");
            io::stdout().flush().map_err(|_| INVALID)?;
            for _ in ranges { transfer.accept(&mut input,&mut file)?; }
        }
        file.sync_all().map_err(|_| "write_failed")?;
        Ok(format!("saved {}",transfer.format.ok_or(INVALID)?))
    })();
    drop(file);
    if result.is_err() { let _ = fs::remove_file(path); }
    result.map_err(String::from)
}

pub fn run() {
    let args: Vec<_> = env::args_os().skip(2).collect();
    let result = match args.as_slice() {
        [mode, path] if mode == "--assemble" => assemble(Path::new(path),false),
        [mode, path] if mode == "--original" => assemble(Path::new(path),true),
        [input, directory, title] => export(Path::new(input), Path::new(directory), &title.to_string_lossy(),None),
        [input,directory,title,ext] => export(Path::new(input),Path::new(directory),&title.to_string_lossy(),Some(&ext.to_string_lossy())),
        _ => Err("invalid_arguments".into()),
    };
    match result {
        Ok(name) => println!("{name}"),
        Err(error) => { eprintln!("{error}"); std::process::exit(1); }
    }
}
