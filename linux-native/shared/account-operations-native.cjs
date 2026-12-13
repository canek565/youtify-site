"use strict";

const fs = require("node:fs");
const file = process.argv[2];
let code = fs.readFileSync(file, "utf8");
function replace(from, until, patch) {
  const start = code.indexOf(from);
  const end = code.indexOf(until, start);
  if (start < 0 || end <= start) throw new Error("Missing account operation: " + from);
  code = code.slice(0, start) + patch + "\n" + code.slice(end);
}

replace("function hashPassword(", "function loadSiteUsers(", `function nativeAccount(operation, data) {
  return JSON.parse(nativeStorage("--account-operation", operation, JSON.stringify(data)));
}
function hashPassword(password, salt) {
  return nativeAccount("legacy-hash", \`\${salt}|\${password}|youtify\`);
}
function parseSiteUsers(data) {
  return nativeAccount("site-users", data ?? null);
}`);
const validationStart = code.indexOf("function upsertAccountFromSite(data) {");
const validationEnd = code.indexOf("  const accounts = loadAccounts();", validationStart);
if (validationStart < 0 || validationEnd < validationStart) throw new Error("Missing account upsert validation");
const validation = code.slice(validationStart, validationEnd);
replace("function upsertAccountFromSite(data) {", "function exportAccounts(", validation + `  const accounts = loadAccounts();
  const siteData = readEncrypted(SITE_COPY_FILE, path.join(DATA_DIR, "site-accounts.json"));
  const users = Array.isArray(siteData?.users) ? siteData.users : [];
  const result = nativeAccount("site-upsert", { data, nick: clean, accounts, users });
  saveAccounts(result.accounts);
  writeEncrypted(SITE_COPY_FILE, { version: 1, users: result.users });
  return result.account;
}`);
fs.writeFileSync(file, code);
