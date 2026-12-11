use super::{invalid, read_response, transfer_audio, MAX_HEADERS};
use std::{
    ffi::c_void,
    io::{self, Cursor, Read},
    ptr::{null, null_mut},
};

type RawHandle = *mut c_void;
const AUTOMATIC_PROXY: u32 = 4;
const SECURE: u32 = 0x0080_0000;
const DISABLE_FEATURE: u32 = 63;
const DISABLE_COOKIES_REDIRECTS_AUTH: u32 = 7;
const RAW_HEADERS_CRLF: u32 = 22;

#[link(name = "winhttp")]
unsafe extern "system" {
    fn WinHttpOpen(agent: *const u16, access: u32, proxy: *const u16, bypass: *const u16, flags: u32) -> RawHandle;
    fn WinHttpConnect(session: RawHandle, server: *const u16, port: u16, reserved: u32) -> RawHandle;
    fn WinHttpOpenRequest(connection: RawHandle, verb: *const u16, object: *const u16, version: *const u16,
        referer: *const u16, types: *const *const u16, flags: u32) -> RawHandle;
    fn WinHttpSetTimeouts(handle: RawHandle, resolve: i32, connect: i32, send: i32, receive: i32) -> i32;
    fn WinHttpSetOption(handle: RawHandle, option: u32, value: *const c_void, length: u32) -> i32;
    fn WinHttpSendRequest(request: RawHandle, headers: *const u16, header_length: u32, optional: *const c_void,
        optional_length: u32, total: u32, context: usize) -> i32;
    fn WinHttpReceiveResponse(request: RawHandle, reserved: *mut c_void) -> i32;
    fn WinHttpQueryHeaders(request: RawHandle, level: u32, name: *const u16, buffer: *mut c_void,
        length: *mut u32, index: *mut u32) -> i32;
    fn WinHttpReadData(request: RawHandle, buffer: *mut c_void, length: u32, read: *mut u32) -> i32;
    fn WinHttpCloseHandle(handle: RawHandle) -> i32;
}

struct Handle(RawHandle);

impl Handle {
    fn new(raw: RawHandle) -> io::Result<Self> {
        if raw.is_null() { Err(io::Error::last_os_error()) } else { Ok(Self(raw)) }
    }
}

impl Drop for Handle {
    fn drop(&mut self) {
        unsafe { WinHttpCloseHandle(self.0); }
    }
}

impl Read for Handle {
    fn read(&mut self, bytes: &mut [u8]) -> io::Result<usize> {
        if bytes.is_empty() { return Ok(0); }
        let mut read = 0;
        check(unsafe { WinHttpReadData(self.0, bytes.as_mut_ptr().cast(), bytes.len().min(u32::MAX as usize) as u32, &mut read) })?;
        Ok(read as usize)
    }
}

fn check(result: i32) -> io::Result<()> {
    if result == 0 { Err(io::Error::last_os_error()) } else { Ok(()) }
}

fn wide(value: &str) -> Vec<u16> {
    value.encode_utf16().chain([0]).collect()
}

fn split_https(url: &str) -> io::Result<(&str, u16, String)> {
    let location = url.strip_prefix("https://").ok_or_else(invalid)?;
    let path_start = location.find(['/', '?', '#']).unwrap_or(location.len());
    let (authority, resource) = location.split_at(path_start);
    let (host, port) = match authority.split_once(':') {
        Some((host, port)) => (host, port.parse::<u16>().ok().filter(|&port| port != 0).ok_or_else(invalid)?),
        None => (authority, 443),
    };
    if host.is_empty() || !host.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-')) {
        return Err(invalid());
    }
    let resource = resource.split('#').next().unwrap_or("");
    let resource = if resource.starts_with('/') { resource.to_string() } else { format!("/{resource}") };
    Ok((host, port, resource))
}

pub(super) fn stream(url: &str, headers: &[String], range: &str) -> io::Result<()> {
    let (host, port, resource) = split_https(url)?;
    let agent = wide("Youtify");
    let session = Handle::new(unsafe { WinHttpOpen(agent.as_ptr(), AUTOMATIC_PROXY, null(), null(), 0) })?;
    check(unsafe { WinHttpSetTimeouts(session.0, 1700, 2500, 2500, 3500) })?;
    let connection = Handle::new(unsafe { WinHttpConnect(session.0, wide(host).as_ptr(), port, 0) })?;
    let mut request = Handle::new(unsafe {
        WinHttpOpenRequest(connection.0, wide("GET").as_ptr(), wide(&resource).as_ptr(), null(), null(), null(), SECURE)
    })?;
    check(unsafe { WinHttpSetOption(request.0, DISABLE_FEATURE, (&DISABLE_COOKIES_REDIRECTS_AUTH as *const u32).cast(), 4) })?;
    let mut wire = headers.join("\r\n");
    wire.push_str("\r\n");
    let wire = wide(&wire);
    check(unsafe { WinHttpSendRequest(request.0, wire.as_ptr(), (wire.len() - 1) as u32, null(), 0, 0, 0) })?;
    check(unsafe { WinHttpReceiveResponse(request.0, null_mut()) })?;
    let mut size = 0u32;
    unsafe { WinHttpQueryHeaders(request.0, RAW_HEADERS_CRLF, null(), null_mut(), &mut size, null_mut()); }
    if size == 0 || size as usize > MAX_HEADERS * 2 || size % 2 != 0 { return Err(invalid()); }
    let mut raw = vec![0u16; size as usize / 2];
    check(unsafe { WinHttpQueryHeaders(request.0, RAW_HEADERS_CRLF, null(), raw.as_mut_ptr().cast(), &mut size, null_mut()) })?;
    let lines = String::from_utf16(&raw).map_err(|_| invalid())?;
    let (status, headers) = read_response(&mut Cursor::new(lines.trim_end_matches('\0')), range)?;
    transfer_audio(&mut request, status, headers)
}
