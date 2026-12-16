use serde_json::{json,Value as V};
use std::cell::RefCell;
mod extract;
mod pipeline;
#[cfg(target_arch="wasm32")]
mod discord;

// Native callers pass the HTTP body directly, without serializing the renderer tree.
pub fn decode_response(mode: &str, body: &[u8], options: &V) -> Option<V> {
    match mode {
        "page" => pipeline::process(7,body),
        "songs" => pipeline::process(8,body),
        "videos" => pipeline::process(9,body),
        "artists" => map_response(3,body,options,false),
        "albums" => map_response(4,body,options,false),
        "release" => map_response(1,body,options,true),
        _ => None
    }
}
thread_local! {static BUF:RefCell<Vec<u8>>=const {RefCell::new(Vec::new())};}
#[unsafe(no_mangle)]
pub extern "C" fn reserve(n:usize)->*mut u8 {
    if n>16*1024*1024{return std::ptr::null_mut()}
    BUF.with_borrow_mut(|b|{b.resize(n,0);b.as_mut_ptr()})
}
#[unsafe(no_mangle)]
pub extern "C" fn output()->*const u8 {BUF.with_borrow(|b|b.as_ptr())}
#[unsafe(no_mangle)]
pub extern "C" fn convert(kind:u32)->usize {
    BUF.with_borrow_mut(|b|{
        if matches!(kind,5..=10) {
            let Some(rows)=pipeline::process(kind,b) else{return 0};
            b.clear();
            if serde_json::to_writer(&mut *b,&rows).is_err(){return 0}
            return b.len()
        }
        let Ok(data)=serde_json::from_slice::<V>(b) else{return 0};
        let Some(rows)=data["items"].as_array() else{return 0};
        let out=map(kind,rows,&data);
        b.clear();
        if serde_json::to_writer(&mut *b,&out).is_err(){return 0}
        b.len()
    })
}
use std::collections::HashSet;

fn s(v:&V)->&str { v.as_str().unwrap_or("") }
fn list(v:&V)->&[V] { v.as_array().map(Vec::as_slice).unwrap_or_default() }
fn first<'a>(options:&[&'a str])->&'a str {
    options.iter().copied().find(|v|!v.is_empty()).unwrap_or("")
}
fn text(v:&V)->String {
    let runs:String=list(&v["runs"]).iter().map(|r|s(&r["text"])).collect();
    first(&[&runs,s(&v["simpleText"]),s(v)]).replace("\\u0026","&").replace("\\&","&").trim().into()
}
fn col(item:&V,i:usize)->&V {
    &item["flexColumns"][i]["musicResponsiveListItemFlexColumnRenderer"]["text"]
}
fn art(v:&V)->&str {
    list(&v["thumbnails"]).last().map(|x|s(&x["url"])).unwrap_or("")
}
fn cover(item:&V)->&str { art(&item["thumbnail"]["musicThumbnailRenderer"]["thumbnail"]) }
fn browse(v:&V)->&V { &v["navigationEndpoint"]["browseEndpoint"] }
fn page(v:&V)->&str {
    s(&browse(v)["browseEndpointContextSupportedConfigs"]["browseEndpointContextMusicConfig"]["pageType"])
}
fn valid_id(id:&str,prefix:&str,min:usize,max:usize)->bool {
    id.strip_prefix(prefix).is_some_and(|v|(min..=max).contains(&v.len()) &&
        v.bytes().all(|c|c.is_ascii_alphanumeric() || c==b'_' || c==b'-'))
}
fn clock(value:&str)->Option<u64>{
    let mut seconds=0u64;
    for (i,part) in value.split(':').enumerate(){
        if i>2 || (i>0 && part.len()!=2) || !part.bytes().all(|b|b.is_ascii_digit()){return None}
        seconds=seconds.checked_mul(60)?.checked_add(part.parse::<u64>().ok()?)?;
    }
    seconds.checked_mul(1000)
}
fn duration(v:&V)->u64 {
    v.as_u64().or_else(||v["ms"].as_u64()).or_else(||clock(&text(v))).unwrap_or(0)
}
fn count(value:&str)->u64 {
    let Some(start)=value.find(|c:char|c.is_ascii_digit()) else{return 0};
    let rest=&value[start..];
    let n=rest.find(|c:char|!c.is_ascii_digit() && c!=',' && c!='.').unwrap_or(rest.len());
    let suffix=rest[n..].trim_start();
    let factor=match suffix.split_whitespace().next().unwrap_or("").to_ascii_uppercase().as_str(){
        "K"=>1e3,"M"=>1e6,"B"=>1e9,_=>1.0
    };
    let raw=if factor==1.0{rest[..n].replace([',','.'],"")}else{rest[..n].replace(',',".")};
    (raw.parse::<f64>().unwrap_or_default()*factor).round() as u64
}
fn audience(label:&str,markers:&[&str])->u64{
    let lower=label.to_lowercase();
    for marker in markers{
        if let Some((part,_))=lower.split_once(marker){
            let mut words=part.split_whitespace().rev();
            let last=words.next().unwrap_or("");
            if matches!(last,"k"|"m"|"b"){
                return count(&format!("{}{}",words.next().unwrap_or(""),last));
            }
            return count(last)
        }
    }
    0
}
fn optional(v:&mut V,key:&str,value:&str){if !value.is_empty(){v[key]=json!(value)}}
fn common(id:&str,title:&str,artist:&str,album:&str,artwork:&str,ms:u64,plays:u64)->V{
    let mut v=json!({"id":format!("yt:{id}"),"youtubeId":id,"platform":"youtube",
        "title":pipeline::clean_title(title),"originalTitle":title,"artist":artist,"album":album,"durationMs":ms,
        "plays":plays,"externalUrl":format!("https://music.youtube.com/watch?v={id}")});
    v["artwork"]=if artwork.is_empty(){json!(format!("https://i.ytimg.com/vi/{id}/hqdefault.jpg"))}else{json!(artwork)};
    v
}
fn is_detail(v:&str)->bool{
    let label=v.to_ascii_lowercase();
    (v.contains(':') && clock(v).is_some()) ||
        (v.len()==4 && v.parse::<u16>().is_ok()) ||
        (v.starts_with(|c:char|c.is_ascii_digit()) && [" plays"," views"," view"].iter().any(|x|label.ends_with(x)))
}
fn music(item:&V,release:&V)->Option<V>{
    let overlay=&item["overlay"]["musicItemThumbnailOverlayRenderer"]["content"]["musicPlayButtonRenderer"]["playNavigationEndpoint"];
    let endpoints=[&item["navigationEndpoint"],&col(item,0)["runs"][0]["navigationEndpoint"],overlay];
    let id=first(&[s(&item["playlistItemData"]["videoId"]),s(&endpoints[0]["watchEndpoint"]["videoId"]),s(&overlay["watchEndpoint"]["videoId"])]);
    let title=text(col(item,0));
    if id.is_empty() || title.is_empty(){return None}
    let kind=endpoints.iter().map(|ep|s(&ep["watchEndpoint"]["watchEndpointMusicSupportedConfigs"]["watchEndpointMusicConfig"]["musicVideoType"]))
        .find(|v|!v.is_empty()).unwrap_or(if release.is_object(){"MUSIC_VIDEO_TYPE_ATV"}else{""});
    let mut names=Vec::new();
    let mut artist_id="";
    for run in list(&col(item,1)["runs"]){
        let name=s(&run["text"]).trim();
        if page(run)=="MUSIC_PAGE_TYPE_ARTIST" && !name.is_empty() && !names.contains(&name){
            if names.is_empty(){artist_id=s(&browse(run)["browseId"])}
            names.push(name);
        }
    }
    let details=text(col(item,1));
    let mut parts:Vec<_>=details.split('•').map(str::trim).filter(|p|!p.is_empty()).collect();
    if parts.first().is_some_and(|p|p.eq_ignore_ascii_case("song")||p.eq_ignore_ascii_case("video")){parts.remove(0);}
    let owner=s(&release["artist"]);
    let compilation=matches!(owner.trim().to_lowercase().as_str(),"various artists"|"разные исполнители"|"різні виконавці");
    let joined=names.join(", ");
    let artist=first(&[&joined,parts.iter().copied().find(|v|!is_detail(v)).unwrap_or(""),
        if compilation{""}else{owner},"Неизвестный исполнитель"]);
    let album=first(&[s(&release["title"]),parts.get(1).copied().filter(|v|!is_detail(v)).unwrap_or("")]);
    let metadata=(1..list(&item["flexColumns"]).len()).map(|i|text(col(item,i))).collect::<Vec<_>>().join(" ");
    let mut ms=duration(&item["fixedColumns"][0]["musicResponsiveListItemFixedColumnRenderer"]["text"]);
    if ms==0{
        ms=metadata.split(|c:char|c!=':'&&!c.is_ascii_digit()).filter(|v|v.contains(':')).find_map(clock).unwrap_or(0);
    }
    let mut track=common(id,&title,artist,album,first(&[cover(item),s(&release["artwork"])]),ms,audience(&metadata,&[" plays"," views"]));
    optional(&mut track,"musicVideoType",kind);
    if !names.is_empty(){track["artistNames"]=json!(names);optional(&mut track,"artistBrowseId",artist_id);}
    if compilation{
        for k in ["id","title","artist","artwork","year"]{
            if !release[k].is_null(){track["compilation"][k]=release[k].clone()}
        }
    }
    Some(track)
}
fn video(row:&V)->Option<V>{
    let id=s(&row["videoId"]);
    if id.is_empty(){return None}
    let title=text(&row["title"]);
    let artist=first(&[s(&row["shortBylineText"]["runs"][0]["text"]),s(&row["ownerText"]["runs"][0]["text"]),"YouTube Music"]);
    let ms=duration(&row["lengthText"]).max(duration(&row["lengthSeconds"]));
    let views=text(&row["viewCountText"]);
    let mut track=common(id,first(&[&title,"Без названия"]),artist,"",art(&row["thumbnail"]),ms,
        count(first(&[&views,&text(&row["shortViewCountText"])])));
    optional(&mut track,"artistArtwork",first(&[
        s(&row["channelThumbnailSupportedRenderers"]["channelThumbnailWithLinkRenderer"]["thumbnail"]["thumbnails"][0]["url"]),
        s(&row["channelThumbnail"]["thumbnails"][0]["url"])]));
    if row["badges"].is_array(){
        track["isLive"]=json!(list(&row["badges"]).iter().any(|b|s(&b["metadataBadgeRenderer"]["style"])=="BADGE_STYLE_TYPE_LIVE_NOW"));
    }
    if row["ownerBadges"].is_array(){
        track["channelVerified"]=json!(list(&row["ownerBadges"]).iter().any(|b|
            matches!(s(&b["metadataBadgeRenderer"]["style"]),"BADGE_STYLE_TYPE_VERIFIED"|"BADGE_STYLE_TYPE_VERIFIED_ARTIST")));
    }
    Some(track)
}
fn artist(item:&V)->Option<V>{
    let id=s(&browse(item)["browseId"]);
    let name=text(col(item,0));
    if !valid_id(id,"UC",22,22) || name.is_empty() || page(item)!="MUSIC_PAGE_TYPE_ARTIST"{return None}
    Some(json!({"id":id,"name":name,"artwork":cover(item),"trackIds":[],
        "popularity":audience(&text(col(item,1)),&[" monthly audience"," subscribers"]),
        "externalUrl":format!("https://music.youtube.com/channel/{id}")}))
}
fn key(text:&str)->String{
    text.to_lowercase().chars().filter(|c|c.is_alphanumeric()).collect()
}
fn album(item:&V,term:&str)->Option<(u8,V)>{
    let id=first(&[s(&browse(item)["browseId"]),s(&browse(&col(item,0)["runs"][0])["browseId"])]);
    let title=text(col(item,0));
    if !valid_id(id,"MPREb_",8,120) || title.is_empty() || term.is_empty(){return None}
    let info=text(col(item,1));
    let mut parts=info.split('•').map(str::trim);
    let kind=parts.next()?;
    let artist=parts.next()?;
    if artist.is_empty() || !matches!(kind,"Album"|"EP"){return None}
    let (a,t)=(key(artist),key(&title));
    let rank=if term==t || term==format!("{a}{t}") || term==format!("{t}{a}"){3}
        else if term==a{2}
        else if term.chars().count()>=3 && t.contains(term){1}
        else{return None};
    let mut row=json!({"id":id,"title":title,"artist":artist,"type":kind});
    optional(&mut row,"artwork",cover(item));
    if let Some(year)=parts.find(|v|v.len()==4 && v.parse::<u16>().is_ok_and(|n|(1900..2100).contains(&n))){
        row["year"]=json!(year);
    }
    if let Some(uid)=list(&col(item,1)["runs"]).iter().map(|r|s(&browse(r)["browseId"])).find(|id|valid_id(id,"UC",22,22)){
        row["artistId"]=json!(uid);
    }
    Some((rank,row))
}
fn map(kind:u32,rows:&[V],data:&V)->V{
    map_items(kind, rows.iter(), data)
}
fn map_response(kind:u32,bytes:&[u8],data:&V,release:bool)->Option<V>{
    let raw=extract::raw(bytes,kind==2).ok()?;
    let mut failed=false;
    let items=raw.into_iter().filter_map(|r|match serde_json::from_str::<V>(r.get()){
        Ok(item) if release && s(&item["playlistItemData"]["playlistSetVideoId"]).is_empty()=>None,
        Ok(item)=>Some(item),
        Err(_)=>{failed=true;None}
    });
    let result=map_items(kind,items,data);
    (!failed).then_some(result)
}
fn map_items<T:std::borrow::Borrow<V>>(kind:u32,rows:impl IntoIterator<Item=T>,data:&V)->V{
    let mut seen=HashSet::new();
    let mut output=Vec::new();
    let mut best=0;
    let term=key(s(&data["phrase"]));
    for item in rows{
        let row=item.borrow();
        let result=match kind{
            1=>music(row,&data["release"]),
            2=>video(row),
            3=>artist(row),
            4=>{
                let Some((rank,album))=album(row,&term) else {continue};
                if rank<best{continue}
                if rank>best{best=rank;output.clear();seen.clear();}
                Some(album)
            }
            _=>None,
        };
        let Some(item)=result else{continue};
        // Preserve repeated tracks on releases, but not repeated search renderers.
        if kind==1 || seen.insert(s(&item["id"]).to_owned()){output.push(item);}
        if kind!=4 && output.len()>=if kind==3{20}else{60}{break}
    }
    if kind==4{output.truncate(8)}
    V::Array(output)
}
#[cfg(target_arch="wasm32")]
mod releases;
#[cfg(target_arch="wasm32")]
mod profile;
// One bounded, byte-accounted LRU. The caller supplies epoch milliseconds and
// copies the returned bytes synchronously before another call reuses BUF.
#[cfg(target_arch="wasm32")]
mod search_cache {
    use super::BUF;
    use std::{cell::RefCell,collections::VecDeque};
    const BUDGET:usize=384*1024;
    struct Entry {key:Box<[u8]>, data:Box<[u8]>, deadline:f64}
    thread_local! {static CACHE:RefCell<VecDeque<Entry>>=const {RefCell::new(VecDeque::new())};}
    #[unsafe(no_mangle)]
    pub extern "C" fn search_entry(key_len:usize,now:f64,deadline:f64)->usize {
        BUF.with_borrow_mut(|buf|CACHE.with_borrow_mut(|cache|{
            if key_len==0 || key_len>buf.len() || !now.is_finite(){return 0;}
            cache.retain(|e|e.deadline>now);
            let (key,data)=buf.split_at(key_len);
            let existing=cache.iter().position(|e|&*e.key==key).and_then(|i|cache.remove(i));
            if data.is_empty(){
                let Some(hit)=existing else{return 0};
                buf.clear();
                buf.extend_from_slice(&hit.data);
                cache.push_back(hit);
                return buf.len()
            }
            if deadline<=now || buf.len()>BUDGET/2{return 0}
            let mut size=buf.len()+cache.iter().map(|e|e.key.len()+e.data.len()).sum::<usize>();
            while size>BUDGET || cache.len()>=32 {
                let Some(e)=cache.pop_front() else {break};
                size-=e.key.len()+e.data.len();
            }
            cache.push_back(Entry{key:key.into(),data:data.into(),deadline});
            0
        }))
    }
}
