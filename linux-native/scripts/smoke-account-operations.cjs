"use strict";

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const binary = path.resolve(process.argv[2]);

function run(operation, value) {
  const result = spawnSync(binary, ["--account-operation", operation], {
    input: JSON.stringify(value), encoding: "utf8", windowsHide: true
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

const legacyInput = "соль|пароль🎵|youtify";
let legacyHash = 2166136261;
for (let index = 0; index < legacyInput.length; index++) {
  legacyHash = Math.imul(legacyHash ^ legacyInput.charCodeAt(index), 16777619);
}
assert.equal(run("legacy-hash", legacyInput), (legacyHash >>> 0).toString(16));
assert.deepEqual(run("site-users", { users: [{ nick: "Тест" }] }), [{ nick: "Тест" }]);
assert.deepEqual(run("site-users", [{ nick: "Тест" }]), [{ nick: "Тест" }]);
assert.deepEqual(run("site-users", null), []);

const result = run("site-upsert", {
  nick: "НовыйНик",
  data: { oldNick: "СтарыйНик", hash: "fixture", salt: "fixture", theme: null },
  accounts: [{ nick: "СтарыйНик", avatar: "fixture-avatar", liked: ["fixture-track"], importedAt: 42 }],
  users: [{ nick: "СтарыйНик" }, { nick: "Другой" }]
});
assert.equal(result.account.nick, "НовыйНик");
assert.equal(result.account.avatar, "fixture-avatar");
assert.equal(result.account.theme, null);
assert.deepEqual(result.account.liked, ["fixture-track"]);
assert.equal(result.account.importedAt, 42);
assert.deepEqual(result.accounts, [result.account]);
assert.deepEqual(result.users.map(user => user.nick), ["НовыйНик", "Другой"]);
const added = run("site-upsert", { nick: "Новый", data: { avatar: "" }, accounts: [], users: [] });
assert.equal(added.account.avatar, null);
assert.deepEqual(added.account.liked, []);
assert.ok(added.account.importedAt > 0);
console.log("Legacy UTF-16 password verification, account lists and synchronized profile merge passed.");

const person = {nick:"Ёжик",salt:"соль",hash:(legacyHash>>>0).toString(16),liked:["track"],createdAt:7};
const input = {nick:" ёЖиК ",password:"пароль🎵",users:[person],accounts:[]};
const registered = run("register",input);
assert.equal(registered.index,0);
assert.equal(registered.account.nick,person.nick);
assert.ok(registered.account.importedAt>0);
assert.equal(run("login",{...input,users:undefined}).needsSite,true);
assert.ok(run("login",input).account.lastLogin>0);
const accounts=[registered.account,{nick:"Other"}];
assert.ok(run("register",{...input,accounts}).error);
assert.ok(run("login",{...input,accounts,password:"wrong"}).error);
assert.ok(run("register",{...input,nick:"bad name"}).error);
assert.ok(run("rename",{accounts,nick:"Ёжик",newNick:"other"}).error);
const renamed=run("rename",{accounts,users:[person],nick:"Ёжик",newNick:" Новый "});
assert.equal(renamed.account.nick,"Новый");
assert.equal(renamed.siteIndex,0);
assert.deepEqual(renamed.account.liked,person.liked);
assert.equal(run("avatar",{accounts,nick:"Ёжик",avatar:"art"}).account.avatar,"art");
assert.equal(run("avatar",{accounts,nick:"Nobody"}),null);
assert.deepEqual(run("export",{accounts:[registered.account]}),{version:1,users:[{...person,avatar:null,theme:null}]});
for(const local of [accounts,[]]){
 const sync=run("sync-profile",{accounts:local,users:[person],data:{nick:"Ёжик",avatar:"changed"}});
 assert.equal(sync.users[0].hash,person.hash);
 assert.equal(sync.users[0].createdAt,7);
 assert.equal(sync.users[0].avatar,"changed");
 assert.deepEqual(sync.users[0].liked,person.liked);
 assert.ok(run("login",{...input,users:undefined,accounts:sync.accounts}).account.lastLogin>0);
}
assert.ok(run("sync-profile",{accounts,data:{nick:"Ёжик",salt:"partial"}}).error);
assert.ok(run("sync-profile",{accounts,data:{oldNick:"Ёжик",nick:"Other"}}).error);
console.log("Profile registration, login, rename, avatar, export, partial sync and collisions passed");
