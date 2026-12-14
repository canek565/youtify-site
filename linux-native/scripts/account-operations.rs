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
    let index = find_name(&accounts,lookup);
    let site_index = find_name(&users,lookup);
    if lookup.to_lowercase() != normalized &&
        (find_name(&accounts,nick).is_some() || find_name(&users,nick).is_some()) {
        return Ok(json!({"error":"Этот никнейм уже занят"}));
    }
    let now = SystemTime::now().duration_since(UNIX_EPOCH).map_err(io::Error::other)?.as_millis() as u64;
    let mut site = json!({
        "nick":nick, "avatar":field_or(data,"avatar",Value::Null), "theme":field_or(data,"theme",Value::Null),
        "liked":field_or(data,"liked",json!([])), "createdAt":now
    });
    let mut account = index.map(|position| accounts[position].clone()).unwrap_or_else(|| json!({
        "avatar":site["avatar"], "theme":site["theme"], "liked":site["liked"], "importedAt":now
    }));
    account["nick"] = nick.into();
    if let Some(i) = site_index {
        for key in ["salt","hash","avatar","theme","liked","createdAt"] {
            if let Some(value) = users[i].get(key) {
                if data.get(key).is_none() && (index.is_none() || account.get(key).is_none()) {
                    account[key] = value.clone();
                }
                if key == "createdAt" { site[key] = value.clone(); }
            }
        }
    }
    if data.get("salt").is_some() != data.get("hash").is_some() ||
        data.get("hash").is_some() && (!data["salt"].is_string() || !data["hash"].is_string()) {
        return Ok(json!({"error":"Неполные данные для входа"}));
    }
    for key in ["salt", "hash"] {
        if let Some(value) = data.get(key) {
            account[key] = value.clone();
            site[key] = value.clone();
        } else if let Some(existing) = account.get(key) {
            site[key] = existing.clone();
        }
    }
    if index.is_some() {
        for key in ["avatar", "theme", "liked"] {
            if let Some(value) = data.get(key) { account[key] = value.clone(); }
        }
    }
    if let Some(position) = index { accounts[position] = account.clone(); } else { accounts.push(account.clone()); }
    for key in ["avatar","theme","liked"] {
        if let Some(value) = account.get(key) { site[key] = value.clone(); }
    }
    if let Some(position) = site_index {
        users[position] = site;
    } else { users.push(site); }
    Ok(json!({"account":account,"accounts":accounts,"users":users}))
}

fn legacy_hash(text: &str) -> String {
    let hash = text.encode_utf16().fold(2166136261_u32, |hash, unit| {
        (hash ^ u32::from(unit)).wrapping_mul(16777619)
    });
    format!("{hash:x}")
}

fn valid_name(value: &Value) -> Result<&str, &'static str> {
    let name = value.as_str().unwrap_or("").trim();
    if !(3..=20).contains(&name.encode_utf16().count()) {
        return Err("Никнейм должен быть от 3 до 20 символов");
    }
    if !name.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, 'А'..='я'|'Ё'|'ё'|'_'|'-')) {
        return Err("Можно использовать буквы, цифры, _ и -");
    }
    Ok(name)
}

fn find_name(list: &[Value], name: &str) -> Option<usize> {
    let key = name.to_lowercase();
    list.iter().position(|a| a["nick"].as_str().is_some_and(|n| n.to_lowercase() == key))
}

fn authenticate(action: &str, input: &Value, accounts: &[Value], now: u64) -> Result<Value, &'static str> {
    let register = action == "register";
    let nick = if register { valid_name(&input["nick"])? }
        else { input["nick"].as_str().unwrap_or("").trim() };
    let local = find_name(accounts, nick);
    let import = register || local.is_none();
    let mut user = if import {
        let Some(users) = input["users"].as_array() else { return Ok(json!({"needsSite":true})) };
        let index = find_name(users,nick).ok_or(if register {
            "Этого никнейма нет на сайте — в базу приложения ничего не добавлено"
        } else { "Аккаунт не найден — в базу приложения ничего не добавлено" })?;
        users[index].clone()
    } else { accounts[local.unwrap()].clone() };
    let invalid = if register { "Неверный пароль для аккаунта с сайта" } else { "Неверный никнейм или пароль" };
    let password = input["password"].as_str().ok_or(invalid)?;
    let salt = user["salt"].as_str().ok_or(invalid)?;
    let expected = legacy_hash(&format!("{salt}|{password}|youtify"));
    if user["hash"].as_str() != Some(&expected) { return Err(invalid); }
    if register && local.is_some() { return Err("Этот аккаунт уже добавлен в приложение"); }
    if import { user["importedAt"] = now.into(); }
    if !register { user["lastLogin"] = now.into(); }
    Ok(json!({"index":local.unwrap_or(accounts.len()),"account":user}))
}

fn export_user(account: &Value, now: u64) -> Value {
    let mut row = json!({
        "avatar":field_or(account,"avatar",Value::Null),
        "theme":field_or(account,"theme",Value::Null),
        "liked":field_or(account,"liked",json!([])),
        "createdAt":field_or(account,"createdAt",now.into())
    });
    for key in ["nick","salt","hash"] {
        if let Some(value) = account.get(key) { row[key] = value.clone(); }
    }
    row
}

fn profile(action: &str, input: &Value) -> Result<Value, &'static str> {
    let accounts = input["accounts"].as_array().ok_or("Нет списка аккаунтов")?;
    let now = SystemTime::now().duration_since(UNIX_EPOCH).map_err(|_| "Ошибка времени")?.as_millis() as u64;
    match action {
        "register" | "login" => authenticate(action,input,accounts,now),
        "export" => Ok(json!({"version":1,"users":accounts.iter().map(|a|export_user(a,now)).collect::<Vec<_>>()})),
        "avatar" | "rename" => {
            let name = if action == "rename" { Some(valid_name(&input["newNick"])?) } else { None };
            let old = input["nick"].as_str().ok_or("Аккаунт не найден")?;
            let Some(index) = accounts.iter().position(|a| a["nick"].as_str()==Some(old)) else {
                return if name.is_some() { Err("Аккаунт не найден") } else { Ok(Value::Null) };
            };
            let mut account = accounts[index].clone();
            let mut site_index = None;
            if let Some(next) = name {
                let key = next.to_lowercase();
                if accounts.iter().enumerate().any(|(i,a)| i!=index && a["nick"].as_str().is_some_and(|n| n.to_lowercase()==key)) {
                    return Err("Этот никнейм уже занят");
                }
                account["nick"] = next.into();
                if let Some(users) = input["users"].as_array() {
                    site_index = find_name(users,old);
                    if find_name(users,next).is_some_and(|i| Some(i)!=site_index) {
                        return Err("Этот никнейм уже занят");
                    }
                }
            } else { account["avatar"] = input["avatar"].clone(); }
            Ok(json!({"index":index,"account":account,"siteIndex":site_index}))
        }
        _ => Err("Неизвестная операция"),
    }
}

fn dispatch() -> io::Result<()> {
    let action = env::args().nth(2).ok_or(io::ErrorKind::InvalidInput)?;
    let mut bytes = Vec::new();
    io::stdin().lock().read_to_end(&mut bytes)?;
    let mut input: Value = serde_json::from_slice(&bytes).map_err(io::Error::other)?;
    let output = match action.as_str() {
        "legacy-hash" => {
            let text = input.as_str().ok_or(io::ErrorKind::InvalidInput)?;
            json!(legacy_hash(text))
        }
        "site-users" => json!(input.as_array().or_else(|| input["users"].as_array()).map(Vec::as_slice).unwrap_or(&[])),
        "site-upsert" => upsert(&input)?,
        "sync-profile" => match valid_name(&input["data"]["nick"]) {
            Ok(nick) => { input["nick"] = nick.to_owned().into(); upsert(&input)? }
            Err(message) => json!({"error":message}),
        },
        "register"|"login"|"avatar"|"rename"|"export" =>
            profile(&action,&input).unwrap_or_else(|message|json!({"error":message})),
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
