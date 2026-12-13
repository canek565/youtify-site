use std::{env, fs::{File, OpenOptions}, io::{self, Read, Write}, path::Path};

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

fn read_backup() -> io::Result<()> {
    let path = env::args_os().nth(2).ok_or(io::ErrorKind::InvalidInput)?;
    let path = Path::new(&path);
    if !path.is_absolute() || !std::fs::metadata(path)?.is_file() {
        return Err(io::ErrorKind::InvalidInput.into());
    }
    let mut contents = Vec::new();
    File::open(path)?.take(LIMIT + 1).read_to_end(&mut contents)?;
    if contents.len() as u64 > LIMIT {
        return Err(io::Error::new(io::ErrorKind::InvalidInput, "Profile backup is too large"));
    }
    io::stdout().write_all(&contents)
}

pub fn import() {
    if let Err(error) = read_backup() {
        eprintln!("{error}");
        std::process::exit(1);
    }
}
