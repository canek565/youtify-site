"use strict";

const { app, askHost, emit } = require("./desktop.cjs");
const { spawn, execFile } = require("node:child_process");
const { promisify } = require("node:util");
const { createHash } = require("node:crypto");
const { mkdtemp, writeFile, rm } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const path = require("node:path");

const run = promisify(execFile);
const site = "https://youtify-site.vercel.app";
const versionPattern = /^\d+\.\d+\.\d+(?:\.\d+)?$/;
const maxBytes = 20 * 1024 * 1024;
let installing = false;

function newer(left, right) {
  const a = left.split(".").map(Number);
  const b = right.split(".").map(Number);
  for (let index = 0; index < Math.max(a.length, b.length); index++) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference !== 0) return difference > 0;
  }
  return false;
}

const mirror = "https://raw.githubusercontent.com/canek565/youtify-site/master";
async function checkUpdate() {
  const [primary, backup] = await Promise.allSettled([checkAt(site), checkAt(mirror)]);
  if (primary.status === "rejected" && backup.status === "rejected") throw primary.reason;
  const a = primary.value, b = backup.value;
  if (!a) return b || null;
  if (!b || newer(a.version,b.version)) return a;
  if (newer(b.version,a.version)) return b;
  if (a.sha256 !== b.sha256 || a.size !== b.size) throw new Error("Release metadata mismatch");
  return a;
}
async function checkAt(origin) {
  const response = await fetch(origin + "/update.json", {
    redirect: "error", cache: "no-store", signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error("Update manifest unavailable");
  const manifest = await response.json();
  const release = manifest.linux;
  if (!release || !versionPattern.test(release.version) ||
      !newer(release.version, app.getVersion())) return null;
  const url = site + "/linux-downloads/Youtify-Linux-" + release.version + ".tar.gz";
  if (release.url !== url || !/^[a-f0-9]{64}$/.test(release.sha256) ||
      !Number.isInteger(release.size) || release.size <= 0 || release.size > maxBytes) {
    throw new Error("Invalid Linux release");
  }
  return { ...release, url: origin + url.slice(site.length), notes: typeof release.notes === "string" ? release.notes :
    release.version === manifest.version && typeof manifest.notes === "string" ? manifest.notes : "" };
}

function progress(value) {
  emit("update:progress", value);
}

async function installUpdate(version) {
  if (installing) throw new Error("An update is already in progress");
  installing = true;
  let dir;
  try {
    const release = await checkUpdate();
    if (!release || release.version !== version) throw new Error("Update version changed");
    const download = async url => {
      const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(60000) });
      if (!response.ok || !response.body) throw new Error("Linux archive unavailable");
      const chunks = [];
      let size = 0;
      const hash = createHash("sha256");
      for await (const chunk of response.body) {
        size += chunk.length;
        if (size > release.size) throw new Error("Unexpected archive size");
        chunks.push(chunk);
        hash.update(chunk);
        progress(Math.floor(size * 95 / release.size));
      }
      if (size !== release.size || hash.digest("hex") !== release.sha256) throw new Error("Invalid archive checksum");
      return chunks;
    };
    let chunks;
    try { chunks = await download(release.url); }
    catch (error) {
      const primary = release.url.startsWith(site + "/") ? site : mirror;
      const secondary = primary === site ? mirror : site;
      chunks = await download(secondary + release.url.slice(primary.length));
    }
    dir = await mkdtemp(path.join(tmpdir(), "youtify-update-"));
    const archive = path.join(dir, "release.tar.gz");
    await writeFile(archive, Buffer.concat(chunks));
    await run("python3", ["-c", [
      "import pathlib, sys, tarfile",
      "with tarfile.open(sys.argv[1], 'r:gz') as archive:",
      "    members = archive.getmembers()",
      "    if any(not (m.isdir() or m.isfile()) or pathlib.PurePosixPath(m.name).is_absolute() or '..' in pathlib.PurePosixPath(m.name).parts for m in members):",
      "        raise ValueError('Invalid archive entry')",
      "    if sum(m.size for m in members) > 20 * 1024 * 1024:",
      "        raise ValueError('Archive too large')",
      "    archive.extractall(sys.argv[2], members=members, filter='data')"
    ].join("\n"), archive, dir]);
    const { stdout } = await run("bash", [path.join(dir, "install-linux.sh"), release.version], { timeout: 30000 });
    const launcher = stdout.trim();
    progress(100);
    // Wait for the native window to exit before relaunching.
    const child = spawn("bash", ["-c", 'while kill -0 "$1" 2>/dev/null; do sleep 0.2; done; exec "$2"', "restart", process.env.YOUTIFY_NATIVE_PID, launcher], {
      detached: true, stdio: "ignore"
    });
    child.unref();
    void askHost("quitForUpdate", null);
    return true;
  } finally {
    installing = false;
    if (dir) await rm(dir, { recursive: true, force: true });
  }
}

module.exports = { checkUpdate, installUpdate };
