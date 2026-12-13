use std::{env, fs, io, path::Path};

pub(crate) fn write_atomic(destination: &Path, input: &mut impl io::Read) -> io::Result<()> {
    let parent = destination.parent().ok_or(io::ErrorKind::InvalidInput)?;
    fs::create_dir_all(parent)?;
    for suffix in 0..1000 {
        let staging = parent.join(format!(".youtify-write-{}-{suffix}", std::process::id()));
        let mut options = fs::OpenOptions::new();
        options.write(true).create_new(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            options.mode(0o600);
        }
        let mut file = match options.open(&staging) {
            Ok(file) => file,
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => continue,
            Err(error) => return Err(error),
        };
        let written = io::copy(input, &mut file).and_then(|_| file.sync_all());
        drop(file);
        let result = written.and_then(|_| fs::rename(&staging, destination));
        if result.is_err() {
            let _ = fs::remove_file(staging);
        }
        return result;
    }
    Err(io::ErrorKind::AlreadyExists.into())
}

fn dispatch(write: bool) -> io::Result<()> {
    let file = env::args_os().nth(2).ok_or(io::ErrorKind::InvalidInput)?;
    let path = Path::new(&file);
    if !path.is_absolute() || path.file_name().is_none() {
        return Err(io::ErrorKind::InvalidInput.into());
    }
    if write {
        write_atomic(path, &mut io::stdin().lock())
    } else {
        io::copy(&mut fs::File::open(path)?, &mut io::stdout().lock()).map(|_| ())
    }
}

pub fn run(write: bool) {
    if let Err(error) = dispatch(write) {
        eprintln!("{error}");
        std::process::exit(1);
    }
}
