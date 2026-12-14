use serde_json::{json,Value};
use std::{io::{self,Read,Write},process::{Command,Stdio}};
use super::catalog_http::query_value;

const WEB:&str="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const PLAYER:&str="Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15";
const LIMIT:usize=16*1024*1024;

struct Request {
    url:String,
    body:Option<Value>,
    agent:&'static str,
    extra:Vec<String>,
    timeout:&'static str,
}

fn identifier(value:&Value,max:usize)->Option<&str>{
    value.as_str().filter(|v|!v.is_empty() && v.len()<=max && v.bytes().all(|c|c.is_ascii_alphanumeric()||b"_-".contains(&c)))
}

fn prepare(mode:&str,data:&Value)->Option<Request>{
    let query=||data["query"].as_str().filter(|v|!v.trim().is_empty()&&v.len()<=4096);
    let mut req=Request{url:String::new(),body:None,agent:WEB,extra:vec![],timeout:"5"};
    match mode {
        "session"=>{
            req.url="https://www.youtube.com/?hl=en".into();
            req.timeout="2.2";
            if cfg!(not(windows)){req.agent=PLAYER;}
        }
        "page"=>{
            req.url=format!("https://music.youtube.com/search?q={}&hl=en&gl=US",query_value(query()?));
            req.timeout="9";
        }
        "release"|"songs"|"artists"|"albums"=>{
            let mut body=json!({"context":{"client":{"clientName":"WEB_REMIX","clientVersion":"1.20260227.01.00","hl":"en","gl":"US"}}});
            let route=if mode=="release" {
                let id=identifier(&data["release"]["id"],126)?;
                if !id.starts_with("MPREb_") || id.len()<14{return None}
                body["browseId"]=id.into();
                "browse"
            } else {
                body["query"]=query()?.into();
                body["params"]=match mode{
                    "artists"=>"EgWKAQIgAWoMEA4QChADEAQQCRAF",
                    "albums"=>"EgWKAQIYAWoMEA4QChADEAQQCRAF",
                    _=>{req.timeout="5.5";"EgWKAQIIAWoMEA4QChADEAQQCRAF"}
                }.into();
                "search"
            };
            req.url=format!("https://music.youtube.com/youtubei/v1/{route}?prettyPrint=false");
            req.extra.push("Origin: https://music.youtube.com".into());
            req.body=Some(body);
        }
        "videos"|"player"|"direct"=>{
            let mut client=json!({"clientName":"ANDROID","clientVersion":"20.10.38","androidSdkVersion":30,"hl":"en","gl":"US"});
            let route=if mode=="videos" {"search"} else {"player"};
            let suffix=if mode=="direct" {
                let visitor=data["visitor"].as_str().filter(|v|!v.is_empty()&&v.len()<4096&&v.bytes().all(|b|b.is_ascii_alphanumeric()||b"_%=-".contains(&b)))?;
                req.agent=PLAYER;
                req.timeout="1.9";
                req.extra=vec!["X-YouTube-Client-Name: 101".into(),"X-YouTube-Client-Version: 1.02".into(),format!("X-Goog-Visitor-Id: {visitor}")];
                client=json!({"clientName":"VISIONOS","clientVersion":"1.02","visitorData":visitor,"deviceMake":"Apple",
                    "deviceModel":"RealityDevice17,1","userAgent":PLAYER,"osName":"visionOS","osVersion":"26.5.23O471","hl":"en","gl":"US"});
                "prettyPrint=false".to_string()
            }else{
                req.timeout="9";
                format!("key={}",identifier(&data["key"],256)?)
            };
            req.url=format!("https://www.youtube.com/youtubei/v1/{route}?{suffix}");
            let mut body=json!({"context":{"client":client}});
            if mode=="videos" {body["query"]=query()?.into();}
            else{
                let id=identifier(&data["id"],11)?;
                if id.len()!=11{return None}
                body["videoId"]=id.into();
                body["contentCheckOk"]=true.into();
                body["racyCheckOk"]=true.into();
            }
            req.body=Some(body);
        }
        _=>return None
    }
    Some(req)
}

// Fixed HTTPS destinations only. Pass headers, query and payload over stdin.
fn fetch(req:Request)->Option<Vec<u8>> {
    #[cfg(windows)]
    let mut cmd={
        use std::os::windows::process::CommandExt;
        let mut c=Command::new(std::path::PathBuf::from(std::env::var_os("SystemRoot")?).join("System32/curl.exe"));
        c.creation_flags(0x08000000);
        c
    };
    #[cfg(not(windows))]
    let mut cmd=Command::new("curl");
    let mut config=format!("url = \"{}\"\nuser-agent = \"{}\"\nheader = \"Accept-Language: en-US,en;q=0.9\"\n",req.url,req.agent);
    for header in req.extra { config.push_str(&format!("header = \"{header}\"\n")); }
    if let Some(body)=req.body {
        let encoded=serde_json::to_string(&body).ok()?.replace('\\',"\\\\").replace('"',"\\\"");
        config.push_str(&format!("header = \"Content-Type: application/json\"\ndata-binary = \"{encoded}\"\n"));
    }
    let mut child=cmd.args(["--disable","--silent","--globoff","--proto","=https","--compressed","--connect-timeout","3",
        "--max-time",req.timeout,"--write-out","%{http_code}","--config","-"])
        .stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().ok()?;
    let result=(||{
        child.stdin.take()?.write_all(config.as_bytes()).ok()?;
        let mut bytes=Vec::new();
        child.stdout.take()?.take((LIMIT+4) as u64).read_to_end(&mut bytes).ok()?;
        if bytes.len()>LIMIT+3 || !bytes.ends_with(b"200") {return None}
        if !child.wait().ok()?.success(){return None}
        bytes.truncate(bytes.len()-3);
        Some(bytes)
    })();
    if result.is_none(){let _=child.kill();let _=child.wait();}
    result
}

fn session(body:&[u8])->Option<Value>{
    let text=std::str::from_utf8(body).ok()?;
    let field=|prefix:&str|text.split_once(prefix)?.1.split('"').next().filter(|s|!s.is_empty()&&s.len()<4096);
    let key=field("\"INNERTUBE_API_KEY\":\"")?;
    let visitor=field("\"VISITOR_DATA\":\"")?;
    Some(json!({"key":key,"visitor":visitor}))
}

fn execute(input:&Value)->Option<Value>{
    let mode=input["mode"].as_str()?;
    let bytes=fetch(prepare(mode,input)?)?;
    match mode{
        "session"=>session(&bytes),
        "direct"|"player"=>{
            let mut data:Value=serde_json::from_slice(&bytes).ok()?;
            if data["playabilityStatus"]["status"]!="OK" || data["videoDetails"]["videoId"]!=input["id"] {return None}
            let obj=data.as_object_mut()?;
            obj.retain(|k,_|matches!(k.as_str(),"playabilityStatus"|"videoDetails"|"streamingData"));
            Some(data)
        }
        _=>youtify_catalog::decode_response(mode,&bytes,input),
    }
}

pub fn run(){
    let result=serde_json::from_reader::<_,Value>(io::stdin().lock().take(512*1024)).ok().and_then(|data|execute(&data));
    let _=serde_json::to_writer(io::stdout().lock(),&result);
}
