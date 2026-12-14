use super::local_storage::write_atomic;
use serde_json::{Value,json};
use std::{env,fs,io::{self,Read},path::Path};

fn invalid()->io::Error {io::ErrorKind::InvalidData.into()}

fn apply(config:&mut Value,patch:&Value)->io::Result<()> {
    for (key,value) in patch.as_object().ok_or_else(invalid)? {
        match key.as_str() {
            "theme"=>{
                if let Some(colors)=value.as_object(){
                    for (name,color) in colors {
                        if color.as_str().is_some_and(|v|!v.trim().is_empty()) {
                            config["theme"][name]=color.clone();
                        }
                    }
                }
            }
            "platformPreference"=>config[key]=match value.as_str(){
                Some("auto"|"youtube"|"deezer"|"soundcloud")=>value.clone(),
                _=>json!("auto"),
            },
            "allowLiveVersions"=>config[key]=json!(cfg!(not(windows)) && value==true),
            "spotifyClientId"|"spotifyClientSecret"|"discordClientId" if !value.is_string()=>{},
            "spotifyEnabled"|"connectDiscordOnLaunch" if !value.is_boolean()=>{},
            _=>config[key]=value.clone(),
        }
    }
    Ok(())
}

fn read_config(path:&Path,mut defaults:Value)->io::Result<Value>{
    if !defaults["theme"].is_object(){return Err(invalid())}
    match fs::read(path) {
        Ok(raw)=>{
            let raw=raw.strip_prefix(&[0xef,0xbb,0xbf]).unwrap_or(&raw);
            let saved:Value=serde_json::from_slice(raw).map_err(|_|invalid())?;
            apply(&mut defaults,&saved)?;
        }
        Err(e) if e.kind()==io::ErrorKind::NotFound=>{},
        Err(e)=>return Err(e),
    }
    Ok(defaults)
}

fn update(path:&Path,input:Value,write:bool)->io::Result<Value>{
    let mut config=read_config(path,input["defaults"].clone())?;
    if !write{return Ok(config)}
    apply(&mut config,&input["patch"])?;
    let prev=&input["previous"];
    let discord=prev["connectDiscordOnLaunch"]!=config["connectDiscordOnLaunch"];
    let spotify=["spotifyClientId","spotifyClientSecret"].iter().any(|k|prev[*k]!=config[*k]);
    let bytes=serde_json::to_vec_pretty(&config).map_err(io::Error::other)?;
    if bytes.len()>15*1024*1024{return Err(invalid())}
    write_atomic(path,&mut bytes.as_slice())?;
    Ok(json!({"config":config,"discordChanged":discord,"spotifyChanged":spotify}))
}

fn dispatch(write:bool)->io::Result<()>{
    let file=env::args_os().nth(2).ok_or_else(invalid)?;
    let path=Path::new(&file);
    if !path.is_absolute() || path.file_name().is_none(){return Err(invalid())}
    let input=serde_json::from_reader(io::stdin().lock().take(48*1024*1024)).map_err(io::Error::other)?;
    serde_json::to_writer(io::stdout().lock(),&update(path,input,write)?).map_err(io::Error::other)
}

pub fn run(write:bool){
    if let Err(error)=dispatch(write){eprintln!("{error}");std::process::exit(1);}
}
