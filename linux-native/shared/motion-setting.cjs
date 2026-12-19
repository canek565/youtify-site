const fs=require("node:fs");
const file=process.argv[2];
let s=fs.readFileSync(file,"utf8");
if(s.includes("function MotionSetting("))process.exit(0);
function applyMotionPreference(disabled){
  document.documentElement.classList.toggle("no-motion",disabled);
  window.dispatchEvent(new Event("youtify-motion"));
}
function MotionSetting({language}){
  const [disabled,setDisabled]=reactExports.useState(()=>document.documentElement.classList.contains("no-motion"));
  const labels={ru:"Без анимаций",uk:"Без анімацій",en:"Disable animations",pl:"Wyłącz animacje",de:"Animationen deaktivieren",es:"Desactivar animaciones",fr:"Désactiver les animations",it:"Disattiva animazioni"};
  return jsxRuntimeExports.jsxs("label",{className:"switch-row",style:{marginTop:16},children:[
    jsxRuntimeExports.jsx("input",{type:"checkbox",id:"disable-motion",checked:disabled,onChange:e=>{
      const off=e.target.checked;
      applyMotionPreference(off);
      setDisabled(off);
      try{localStorage.setItem("youtify-no-motion",off?"1":"0")}catch{}
    }}),
    jsxRuntimeExports.jsx("span",{className:"switch"}),
    jsxRuntimeExports.jsx("span",{children:labels[language]||labels.en})
  ]});
}
function edit(from,to){
  if(s.split(from).length!==2)throw Error("Unexpected motion marker "+from);
  s=s.replace(from,()=>to);
}
const mark="function SettingsModal() {";
edit(mark,applyMotionPreference+"\n"+MotionSetting+'\ntry{applyMotionPreference(localStorage.getItem("youtify-no-motion")==="1")}catch{}\n'+mark);
const select=s.split("\n").find(l=>l.includes("children:APP_LANGUAGES.map(")).trimEnd();
edit(select,select+',\n        jsxRuntimeExports.jsx(MotionSetting,{language})');
edit('reduced.matches || !line.animate','reduced.matches || document.documentElement.classList.contains("no-motion") || !line.animate');
edit('[reduced,"change",measure]','[reduced,"change",measure],[window,"youtify-motion",measure]');
edit('behavior: matchMedia(', 'behavior: document.documentElement.classList.contains("no-motion") || matchMedia(');
fs.writeFileSync(file,s);
