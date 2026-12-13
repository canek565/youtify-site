use serde_json::{Value, json};
use std::{env, io::{self, Read}, time::{SystemTime, UNIX_EPOCH}};

fn field_or(value: &Value, key: &str, default: Value) -> Value {
    match &value[key] {
        Value::Null | Value::Bool(false) => default,
        Value::String(text) if text.is_empty() => default,
        Value::Number(number) if number.as_f64() == Some(0.0) => default,
        value => value.clone(),
    }
}

fn upsert(input: &Value) -> io::Result<Value> {
    let data = &input["data"];
    let nick = input["nick"].as_str().ok_or(io::ErrorKind::InvalidInput)?;
    let lookup = data["oldNick"].as_str().filter(|nick| !nick.is_empty()).unwrap_or(nick);
    let mut accounts = input["accounts"].as_array().cloned().unwrap_or_default();
    let mut users = input["users"].as_array().cloned().unwrap_or_default();
    let normalized = nick.to_lowercase();
    let index = accounts.iter().position(|account| account["nick"].as_str() == Some(lookup))
        .or_else(|| accounts.iter().position(|account| account["nick"].as_str().is_some_and(|value| value.to_lowercase() == normalized)));
    let now = SystemTime::now().duration_since(UNIX_EPOCH).map_err(io::Error::other)?.as_millis() as u64;
    let mut site = json!({
        "nick":nick, "avatar":field_or(data,"avatar",Value::Null), "theme":field_or(data,"theme",Value::Null),
        "liked":field_or(data,"liked",json!([])), "createdAt":now
    });
    let mut account = index.map(|position| accounts[position].clone()).unwrap_or_else(|| json!({
        "avatar":site["avatar"], "theme":site["theme"], "liked":site["liked"], "importedAt":now
    }));
    account["nick"] = nick.into();
    for key in ["salt", "hash"] {
        if let Some(value) = data.get(key) {
            account[key] = value.clone();
            site[key] = value.clone();
        } else {
            account.as_object_mut().ok_or(io::ErrorKind::InvalidData)?.remove(key);
        }
    }
    if index.is_some() {
        for key in ["avatar", "theme", "liked"] {
            if let Some(value) = data.get(key) { account[key] = value.clone(); }
        }
    }
    if let Some(position) = index { accounts[position] = account.clone(); } else { accounts.push(account.clone()); }
    if let Some(position) = users.iter().position(|user| user["nick"].as_str() == Some(lookup)) {
        users[position] = site;
    } else { users.push(site); }
    Ok(json!({"account":account,"accounts":accounts,"users":users}))
}

fn dispatch() -> io::Result<()> {
    let action = env::args().nth(2).ok_or(io::ErrorKind::InvalidInput)?;
    let mut bytes = Vec::new();
    io::stdin().lock().read_to_end(&mut bytes)?;
    let input: Value = serde_json::from_slice(&bytes).map_err(io::Error::other)?;
    let output = match action.as_str() {
        "legacy-hash" => {
            let text = input.as_str().ok_or(io::ErrorKind::InvalidInput)?;
            let hash = text.encode_utf16().fold(2166136261_u32, |hash, unit| {
                (hash ^ u32::from(unit)).wrapping_mul(16777619)
            });
            json!(format!("{hash:x}"))
        }
        "site-users" => json!(input.as_array().or_else(|| input["users"].as_array()).map(Vec::as_slice).unwrap_or(&[])),
        "site-upsert" => upsert(&input)?,
        _ => return Err(io::ErrorKind::InvalidInput.into()),
    };
    serde_json::to_writer(io::stdout(), &output).map_err(io::Error::other)
}

pub fn run() {
    if let Err(error) = dispatch() {
        eprintln!("{error}");
        std::process::exit(1);
    }
}
