const fs = require("node:fs");
const file = process.argv[2];
let code = fs.readFileSync(file,"utf8");
function block(start,end,replacement) {
  const i=code.indexOf("function "+start+"("), j=code.indexOf("function "+end+"(",i);
  if(i<0 || j<i) throw Error("Missing profile hook "+start);
  code=code.slice(0,i)+replacement+code.slice(j);
}
block("hashPassword","parseSiteUsers","");
block("makeAccount","logoutAccount",`function profileOperation(action,input) {
  const result = nativeAccount(action,input);
  if (result?.error) throw new Error(result.error);
  return result;
}
function saveProfileChange(accounts,result,activate) {
  if (!result) return null;
  if (!Number.isInteger(result.index) || result.index < 0 || result.index > accounts.length || !result.account?.nick) {
    throw new Error("Invalid profile response");
  }
  accounts[result.index] = result.account;
  saveAccounts(accounts);
  if (activate) setCurrentNick(result.account.nick);
  return result.account;
}
function authenticateProfile(action,nick,password) {
  const accounts = loadAccounts();
  const input = {accounts,nick,password};
  if (action === "register") input.users = loadSiteUsers();
  let result = profileOperation(action,input);
  if (result.needsSite) result = profileOperation(action,{...input,users:loadSiteUsers()});
  return saveProfileChange(accounts,result,true);
}
function registerAccount(nick,password) {
  return authenticateProfile("register",nick,password);
}
function loginAccount(nick,password) {
  return authenticateProfile("login",nick,password);
}
function updateAccountAvatar(nick,avatar) {
  const accounts = loadAccounts();
  return saveProfileChange(accounts,profileOperation("avatar",{accounts,nick,avatar}),false);
}
function updateAccountNick(nick,newNick) {
  const accounts = loadAccounts();
  const site = readEncrypted(SITE_COPY_FILE,path.join(DATA_DIR,"site-accounts.json"));
  const result = profileOperation("rename",{accounts,nick,newNick,users:site?.users});
  const account = saveProfileChange(accounts,result,false);
  if (result.siteIndex != null) {
    site.users[result.siteIndex].nick = account.nick;
    writeEncrypted(SITE_COPY_FILE,site);
  }
  setCurrentNick(account.nick);
  return account;
}
function upsertAccountFromSite(data) {
  const accounts = loadAccounts();
  const site = readEncrypted(SITE_COPY_FILE,path.join(DATA_DIR,"site-accounts.json"));
  const users = Array.isArray(site?.users) ? site.users : [];
  const result = profileOperation("sync-profile",{data,accounts,users});
  saveAccounts(result.accounts);
  writeEncrypted(SITE_COPY_FILE,{version:1,users:result.users});
  return result.account;
}
function exportAccounts() {
  return profileOperation("export",{accounts:loadAccounts()});
}
`);
fs.writeFileSync(file,code);
