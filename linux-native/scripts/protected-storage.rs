use std::{env, fs, io::{self, Read, Write}, path::Path, time::{SystemTime, UNIX_EPOCH}};
use serde_json::{Value, json};
use super::local_storage::write_atomic;

#[cfg(windows)]
fn crypt(_directory: &Path, input: &[u8], seal: bool) -> io::Result<Vec<u8>> {
    use std::{ffi::c_void, ptr};
    #[repr(C)]
    struct Blob { length: u32, data: *mut u8 }
    #[link(name = "crypt32")]
    unsafe extern "system" {
        fn CryptProtectData(input: *const Blob, description: *const u16, entropy: *const Blob,
            reserved: *mut c_void, prompt: *mut c_void, flags: u32, output: *mut Blob) -> i32;
        fn CryptUnprotectData(input: *const Blob, description: *mut *mut u16, entropy: *const Blob,
            reserved: *mut c_void, prompt: *mut c_void, flags: u32, output: *mut Blob) -> i32;
    }
    #[link(name = "kernel32")]
    unsafe extern "system" { fn LocalFree(memory: *mut c_void) -> *mut c_void; }
    let source = Blob { length: input.len().try_into().map_err(|_| io::ErrorKind::InvalidInput)?, data: input.as_ptr().cast_mut() };
    let mut output = Blob { length: 0, data: ptr::null_mut() };
    unsafe {
        let ok = if seal {
            CryptProtectData(&source, ptr::null(), ptr::null(), ptr::null_mut(), ptr::null_mut(), 1, &mut output)
        } else {
            CryptUnprotectData(&source, ptr::null_mut(), ptr::null(), ptr::null_mut(), ptr::null_mut(), 1, &mut output)
        };
        if ok == 0 { return Err(io::Error::last_os_error()); }
        let result = if output.length == 0 { Vec::new() }
            else { std::slice::from_raw_parts(output.data, output.length as usize).to_vec() };
        if !output.data.is_null() { LocalFree(output.data.cast()); }
        Ok(result)
    }
}

#[cfg(not(windows))]
fn crypt(directory: &Path, input: &[u8], seal: bool) -> io::Result<Vec<u8>> {
    use aes_gcm::{Aes256Gcm, KeyInit, Nonce, Tag, aead::AeadInPlace};
    use std::os::unix::fs::OpenOptionsExt;
    const FORMAT: &[u8] = b"YTF1";
    let invalid = || io::Error::new(io::ErrorKind::InvalidData, "Invalid protected data");
    let file = directory.join("storage.key");
    let key = match fs::read(&file) {
        Ok(key) => key,
        Err(error) if seal && error.kind() == io::ErrorKind::NotFound => {
            let mut key = vec![0; 32];
            getrandom::getrandom(&mut key).map_err(|_| io::Error::other("Random generator failed"))?;
            fs::create_dir_all(directory)?;
            match fs::OpenOptions::new().create_new(true).write(true).mode(0o600).open(&file) {
                Ok(mut output) => {
                    if let Err(error) = output.write_all(&key).and_then(|_| output.sync_all()) {
                        drop(output);
                        let _ = fs::remove_file(&file);
                        return Err(error);
                    }
                    key
                }
                Err(error) if error.kind() == io::ErrorKind::AlreadyExists => fs::read(&file)?,
                Err(error) => return Err(error),
            }
        }
        Err(error) => return Err(error),
    };
    let cipher = Aes256Gcm::new_from_slice(&key).map_err(|_| invalid())?;
    if seal {
        let mut nonce = [0; 12];
        getrandom::getrandom(&mut nonce).map_err(|_| io::Error::other("Random generator failed"))?;
        let mut bytes = input.to_vec();
        let tag = cipher.encrypt_in_place_detached(Nonce::from_slice(&nonce), b"", &mut bytes).map_err(|_| invalid())?;
        return Ok([FORMAT, &nonce, tag.as_slice(), &bytes].concat());
    }
    if input.len() < 32 || !input.starts_with(FORMAT) { return Err(invalid()); }
    let mut bytes = input[32..].to_vec();
    cipher.decrypt_in_place_detached(Nonce::from_slice(&input[4..16]), b"", &mut bytes,
        Tag::from_slice(&input[16..32])).map_err(|_| invalid())?;
    Ok(bytes)
}

fn read_protected(directory: &Path, file: &Path) -> io::Result<Vec<u8>> {
    crypt(directory, &fs::read(file)?, false)
}

fn write_protected(directory: &Path, file: &Path, input: &[u8]) -> io::Result<()> {
    write_atomic(file, &mut crypt(directory, input, true)?.as_slice())
}

fn sync_state(directory: &Path, file: &Path) -> io::Result<Value> {
    let mut state = json!({"revision":0,"updatedAt":0,"nick":"","avatar":null,"playlists":[],"liked":[],"recent":[]});
    if file.try_exists()? {
        let saved: Value = serde_json::from_slice(&read_protected(directory,file)?).map_err(io::Error::other)?;
        let Value::Object(fields) = saved else {return Err(io::ErrorKind::InvalidData.into())};
        state.as_object_mut().unwrap().extend(fields);
    }
    Ok(state)
}

pub fn command(action: &str) -> io::Result<()> {
    let args: Vec<_> = env::args_os().skip(2).collect();
    let [directory, file] = args.as_slice() else { return Err(io::ErrorKind::InvalidInput.into()) };
    let directory = Path::new(directory);
    let file = Path::new(file);
    if !directory.is_absolute() || !file.is_absolute() { return Err(io::ErrorKind::InvalidInput.into()); }
    match action {
        "--protected-read" => io::stdout().write_all(&read_protected(directory, file)?),
        "--sync-read" => serde_json::to_writer(io::stdout(), &sync_state(directory, file)?).map_err(io::Error::other),
        "--protected-write" | "--sync-write" => {
            let mut input = Vec::new();
            io::stdin().lock().read_to_end(&mut input)?;
            if action == "--protected-write" { return write_protected(directory, file, &input); }
            let patch: Value = serde_json::from_slice(&input).map_err(io::Error::other)?;
            let mut state = sync_state(directory, file)?;
            let revision = state["revision"].as_u64().unwrap_or(0).saturating_add(1);
            let Value::Object(fields) = patch else { return Err(io::ErrorKind::InvalidInput.into()) };
            for key in ["liked","recent","playlists"] {
                if fields.get(key).is_some_and(|v| !v.is_array()) {return Err(io::ErrorKind::InvalidInput.into())}
            }
            if fields.get("account").is_some_and(|v| !v.is_null() && !v.is_object()) {return Err(io::ErrorKind::InvalidInput.into())}
            state.as_object_mut().unwrap().extend(fields);
            state["revision"] = revision.into();
            state["updatedAt"] = (SystemTime::now().duration_since(UNIX_EPOCH).map_err(io::Error::other)?.as_millis() as u64).into();
            let output = serde_json::to_vec_pretty(&state).map_err(io::Error::other)?;
            if output.len() > 16*1024*1024 {return Err(io::ErrorKind::InvalidData.into())}
            write_protected(directory, file, &output)?;
            io::stdout().write_all(&output)
        }
        _ => Err(io::ErrorKind::InvalidInput.into()),
    }
}

pub fn run(action: &str) {
    if let Err(error) = command(action) {
        eprintln!("{error}");
        std::process::exit(1);
    }
}
