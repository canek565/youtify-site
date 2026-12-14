use super::{BUF, V, json, s};
const MAX_FRAME:usize=8*1024*1024;

fn label(value:&str)->String{
    let value=value.trim();
    if value.encode_utf16().count()<=128 {return value.into()}
    let mut out=String::new();
    let mut size=0;
    for c in value.chars(){
        size+=c.len_utf16();
        if size>127{break}
        out.push(c);
    }
    out.push('…');
    out
}

fn web_link(url:&str,https_only:bool)->bool{
    let Some((scheme,rest))=url.split_once("://") else{return false};
    let host=rest.split(['/','?','#']).next().unwrap_or("");
    (scheme.eq_ignore_ascii_case("https") || !https_only && scheme.eq_ignore_ascii_case("http"))
        && !host.is_empty() && !host.contains('@') && !url.contains('\\')
        && !url.chars().any(|c|c.is_control() || c.is_whitespace())
}

fn milliseconds(number:&V)->u64 {
    number.as_f64().unwrap_or_default().clamp(0.0, 9_007_199_254_740_991.0) as u64
}

fn activity(data:&V)->V{
    let track=&data["track"];
    if !track.is_object() || data["playing"]!=true {return V::Null}
    let platform=match s(&track["platform"]).to_ascii_lowercase().as_str(){
        "spotify"=>"Spotify","deezer"=>"Deezer","soundcloud"=>"SoundCloud",
        _=>"YouTube Music"
    };
    let now=milliseconds(&data["now"]);
    let duration=milliseconds(&track["durationMs"]);
    let progress=milliseconds(&data["progressMs"]);
    let start=now.saturating_sub(if duration==0{progress}else{progress.min(duration)});
    let mut timestamps=json!({"start":start});
    if duration>0 {timestamps["end"]=json!(start.saturating_add(duration))}
    let album=s(&track["album"]).trim();
    let cover=s(&track["artwork"]);
    let mut profile=json!({
        "name":"Youtify","type":2,"instance":false,"created_at":now,
        "timestamps":timestamps,
        "assets":{
            "large_image":if web_link(cover,true){cover}else{"youtify"},
            "large_text":label(if album.is_empty(){platform}else{album}),
            "small_text":format!("Youtify · {platform}")
        }
    });
    let title=label(s(&track["title"]));
    let artist=s(&track["artist"]).trim();
    if !title.is_empty(){profile["details"]=title.into()}
    if !artist.is_empty(){profile["state"]=label(&format!("by {artist}")).into()}
    let url=s(&track["externalUrl"]);
    if web_link(url,false) && url.len()<=512 {
        let destination=if platform=="YouTube Music" {"YouTube"} else {platform};
        profile["buttons"]=json!([{"label":format!("Открыть в {destination}"),"url":url}]);
    }
    profile
}

fn decode(input:&[u8])->Option<V>{
    if input.len()<8{return Some(json!({"used":0}))}
    let op=u32::from_le_bytes(input[..4].try_into().ok()?);
    let size=u32::from_le_bytes(input[4..8].try_into().ok()?) as usize;
    if size>MAX_FRAME {return Some(json!({"oversize":true}))}
    if input.len()<8+size {return Some(json!({"used":0}))}
    let mut packet=json!({"used":8+size,"op":op});
    if let Ok(value)=serde_json::from_slice::<V>(&input[8..8+size]){
        packet["data"]=value;
    }
    Some(packet)
}

#[unsafe(no_mangle)]
pub extern "C" fn discord_message(operation:u32,opcode:u32)->usize{
    BUF.with_borrow_mut(|buf|{
        let value=match operation{
            0=>serde_json::from_slice::<V>(buf).ok().map(|v|activity(&v)),
            1=>{
                let size=buf.len();
                if size>MAX_FRAME{return 0}
                buf.resize(size+8,0);
                buf.copy_within(0..size,8);
                buf[..4].copy_from_slice(&opcode.to_le_bytes());
                buf[4..8].copy_from_slice(&(size as u32).to_le_bytes());
                return buf.len();
            }
            2=>decode(buf),
            _=>None
        };
        let Some(value)=value else{return 0};
        buf.clear();
        if serde_json::to_writer(&mut *buf,&value).is_err(){return 0}
        buf.len()
    })
}
