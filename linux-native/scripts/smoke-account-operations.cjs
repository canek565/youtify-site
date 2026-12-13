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
