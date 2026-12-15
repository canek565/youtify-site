const fs=require("node:fs");
const file=process.argv[2];
let s=fs.readFileSync(file,"utf8").replaceAll("\r\n","\n");
function block(a,b,body){
 const start=s.indexOf(a),end=s.indexOf(b,start);
 if(start<0||end<0)throw Error(a);
 s=s.slice(0,start)+body+s.slice(end);
}
block("  if (data.provider_name","\n}",`  const row=profileData(6,{data,path:url.pathname,url:url.href,artwork:artworkUrl(data?.thumbnail_url)});
  if(!row)return [];
  const {titleInput,...track}=row;
  return [{...track,title:runSearch("embedTitle",titleInput)}];`);
block("function publicArtistData","async function listPublicArtistPages",`const profileData=require("./release-cache.cjs").processRows;

`);
block("  const account = publicArtistData","  const raw =",`  const {account,paths}=profileData(4,{page,popular,slug});
`);
block("  const links = new Set([...artistLinks","\n}",`  const links=[];
  for(const path of paths){
    const url=soundCloudUrl("https://soundcloud.com"+path);
    if(url?.hostname==="soundcloud.com" && url.pathname.startsWith("/"+slug+"/"))links.push(url.href);
  }
  const {indices,extra}=profileData(5,{known:tracks.map(t=>t.soundCloudUrl),links});
  const result=indices.map(index=>tracks[index]);
  const avatar=artworkUrl(account?.user.avatar_url);
  for(let i=0;i<extra.length;i+=6){
    const rows=await Promise.all(extra.slice(i,i+6).map(link=>resolveSoundCloudLink(link).catch(()=>[])));
    for(const list of rows)for(const row of list)result.push({...row,artistArtwork:avatar});
  }
  return result;`);
fs.writeFileSync(file,s);
