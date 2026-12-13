use std::{env, fs::OpenOptions, io::{self, Read, Write}, path::Path};

const LIMIT: u64 = 10 * 1024 * 1024;

fn save(directory: &Path, date: &str, contents: &[u8]) -> io::Result<String> {
    if !directory.is_absolute() || date.len() != 10 ||
        !date.bytes().enumerate().all(|(index, byte)| {
            if index == 4 || index == 7 { byte == b'-' } else { byte.is_ascii_digit() }
        }) {
        return Err(io::Error::new(io::ErrorKind::InvalidInput, "Invalid profile destination"));
    }
    for suffix in 0..10000 {
        let name = if suffix == 0 { format!("Youtify-Profile-{date}.json") }
            else { format!("Youtify-Profile-{date} ({suffix}).json") };
        let path = directory.join(&name);
        let mut options = OpenOptions::new();
        options.write(true).create_new(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            options.mode(0o600);
        }
        let mut file = match options.open(&path) {
            Ok(file) => file,
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => continue,
            Err(error) => return Err(error),
        };
        if let Err(error) = file.write_all(contents).and_then(|_| file.sync_all()) {
            drop(file);
            let _ = std::fs::remove_file(path);
            return Err(error);
        }
        return Ok(name);
    }
    Err(io::Error::new(io::ErrorKind::AlreadyExists, "Too many copies of this profile backup"))
}

fn export() -> io::Result<String> {
    let args: Vec<_> = env::args_os().skip(2).collect();
    let [directory, date] = args.as_slice() else {
        return Err(io::Error::new(io::ErrorKind::InvalidInput, "Invalid profile arguments"));
    };
    let mut contents = Vec::new();
    io::stdin().take(LIMIT + 1).read_to_end(&mut contents)?;
    if contents.len() as u64 > LIMIT || std::str::from_utf8(&contents).is_err() {
        return Err(io::Error::new(io::ErrorKind::InvalidInput, "Invalid profile backup"));
    }
    save(Path::new(directory), &date.to_string_lossy(), &contents)
}

pub fn run() {
    match export() {
        Ok(name) => println!("{name}"),
        Err(error) => { eprintln!("{error}"); std::process::exit(1); }
    }
}
