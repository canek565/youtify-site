"use strict";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const binary = path.resolve(process.argv[2]);
const directory = fs.mkdtempSync(path.join(os.tmpdir(), "youtify-protected-test-"));
const accounts = path.join(directory, "accounts.enc");
const sync = path.join(directory, "sync.enc");
const key = crypto.randomBytes(32);

function run(executable, args, input, expected = 0) {
  const result = spawnSync(executable, args, { input, windowsHide: true });
  assert.ifError(result.error);
  assert.equal(result.status, expected, result.stderr.toString());
  return result.stdout;
}
function legacy(input, protect) {
  if (process.platform === "win32") {
    return run(path.resolve(process.argv[3]), [protect ? "--protect" : "--unprotect"], input);
  }
  if (protect) {
    const nonce = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", key, nonce);
    const encrypted = Buffer.concat([cipher.update(input), cipher.final()]);
    return Buffer.concat([Buffer.from("YTF1"), nonce, cipher.getAuthTag(), encrypted]);
  }
  assert.equal(input.subarray(0, 4).toString(), "YTF1");
  const cipher = crypto.createDecipheriv("aes-256-gcm", key, input.subarray(4, 16));
  cipher.setAuthTag(input.subarray(16, 32));
  return Buffer.concat([cipher.update(input.subarray(32)), cipher.final()]);
}
try {
  if (process.platform !== "win32") fs.writeFileSync(path.join(directory, "storage.key"), key, { mode: 0o600 });
  const account = Buffer.from('{"nick":"Мой аккаунт"}');
  fs.writeFileSync(accounts, legacy(account, true));
  assert.deepEqual(run(binary, ["--protected-read", directory, accounts]), account);
  run(binary, ["--protected-write", directory, accounts], account);
  assert.deepEqual(legacy(fs.readFileSync(accounts), false), account);
  const damaged = fs.readFileSync(accounts);
  damaged[damaged.length - 1] ^= 1;
  fs.writeFileSync(accounts, damaged);
  run(binary, ["--protected-read", directory, accounts], undefined, 1);
  fs.writeFileSync(sync, legacy(Buffer.from('{"revision":4,"nick":"Тест","liked":[1]}'), true));
  const update = JSON.parse(run(binary, ["--sync-write", directory, sync], '{"revision":999,"recent":[2]}'));
  assert.equal(update.revision, 5);
  assert.equal(update.nick, "Тест");
  assert.deepEqual(update.liked, [1]);
  assert.deepEqual(update.recent, [2]);
  assert.deepEqual(JSON.parse(legacy(fs.readFileSync(sync), false)), update);
  assert.deepEqual(JSON.parse(run(binary, ["--sync-read", directory, sync])), update);
  console.log("Legacy and Rust protection interoperate. Authentication and sync revision verified.");
} finally {
  for (const name of ["accounts.enc", "sync.enc", "storage.key"]) fs.rmSync(path.join(directory, name), { force: true });
  fs.rmdirSync(directory);
}
