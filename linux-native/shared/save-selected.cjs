const fs=require('fs');
async function saveSelectedTrack(options,track,lookup,save){
 if(!track||options.local)return save(options);
 const source=typeof options.source==="object"?options.source?.url:options.source;
 const original=await save({...options,source});
 if(original?.status!=="unavailable")return original;
 const linked=lookup(track);
 const url=linked&&!linked.preview&&linked.url;
 if(url&&(options.stream||source!==url)){
   return save({...options,source:url,stream:undefined});
 }
 return options.stream?{status:"source_unavailable"}:original;
}
function install(file){
 let s=fs.readFileSync(file,"utf8");
 if(s.includes("async function saveSelectedTrack("))return;
 const start=s.indexOf("function Mp3Button(");
 if(start<0)throw Error("No MP3 button");
 const begin=s.indexOf("const result = await api.exportMp3({",start);
 const end=s.indexOf("});",begin);
 if(begin<0||end<0||end-begin>550)throw Error("Export invocation changed");
 s=s.slice(0,start)+saveSelectedTrack+"\n"+s.slice(start,begin)+s.slice(begin,end).replace("api.exportMp3(","saveSelectedTrack(")+"},track,soundCloudSourceForTrack,o=>api.exportMp3(o));\n      if(result?.status===\"source_unavailable\")return showToast(tr(\"Текущий источник недоступен для сохранения\"));"+s.slice(end+3);
 s=s.replace('  "Скачать MP3":','  "Текущий источник недоступен для сохранения":{en:"Current source unavailable for saving",uk:"Поточне джерело недоступне для збереження",de:"Aktuelle Quelle nicht zum Speichern verfügbar",fr:"Source indisponible pour la sauvegarde",es:"Fuente no disponible para guardar",it:"Sorgente non disponibile per il salvataggio",pl:"Nie można zapisać z bieżącego źródła"},\n  "Скачать MP3":');
 fs.writeFileSync(file,s)
}
module.exports=install;
module.exports.saveSelectedTrack=saveSelectedTrack;
