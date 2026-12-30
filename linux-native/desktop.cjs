"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const readline = require("node:readline");
const { randomBytes, createCipheriv, createDecipheriv } = require("node:crypto");

const root = __dirname;
const appData = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config");
const userData = process.env.YOUTIFY_DATA_DIR || path.join(appData, "youtify-linux");
fs.mkdirSync(userData, { recursive: true, mode: 0o700 });
const version = require("./package.json").version;
const handlers = new Map();
const requests = new Map();
let nextId = 0;
let audioPort;

console.log = console.error;
console.warn = console.error;
const send = message => process.stdout.write(JSON.stringify(message) + "\n");
const emit = (name, value) => send({ type: "event", name, value });
const askHost = (name, value) => new Promise((resolve, reject) => {
  const id = ++nextId;
  const timer = setTimeout(() => {
    if (requests.delete(id)) reject(new Error("Youtify host timeout"));
  }, 15 * 60 * 1000);
  timer.unref();
  requests.set(id, { resolve, reject, timer });
  try {
    send({ type: "host", id, name, value });
  } catch (error) {
    clearTimeout(timer);
    requests.delete(id);
    reject(error);
  }
});

const localFormat = Buffer.from("YTF1");
function localKey() {
  const keyFile = path.join(userData, "storage.key");
  try { fs.writeFileSync(keyFile, randomBytes(32), { mode: 0o600, flag: "wx" }); }
  catch (error) { if (error.code !== "EEXIST") throw error; }
  return fs.readFileSync(keyFile);
}

const app = { getAppPath: () => root, getPath: name => name === "userData" ? userData : appData, getVersion: () => version };
module.exports = {
  app, askHost, emit,
  fetchMedia: (url, options) => fetch(url, options),
  getAudioPort: () => audioPort,
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString(text) {
      const nonce = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", localKey(), nonce);
      const bytes = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
      return Buffer.concat([localFormat, nonce, cipher.getAuthTag(), bytes]);
    },
    decryptString(bytes) {
      if (!bytes.subarray(0, 4).equals(localFormat)) throw new Error("Sign in again to restore credentials from the previous keyring.");
      const cipher = createDecipheriv("aes-256-gcm", localKey(), bytes.subarray(4, 16));
      cipher.setAuthTag(bytes.subarray(16, 32));
      return Buffer.concat([cipher.update(bytes.subarray(32)), cipher.final()]).toString("utf8");
    }
  },
  dialog: {
    chooseProfileFolder: title => askHost("chooseProfileFolder", title),
    showOpenDialog: options => askHost("openFile", options.title),
    chooseAudioFile: title => askHost("openAudioFile", title),
  },
  shell: { openExternal: url => askHost("openUrl", url) },
  setZoom: percent => askHost("setZoom", percent),
  checkUpdate: () => require("./update-native.cjs").checkUpdate(),
  installUpdate: version => require("./update-native.cjs").installUpdate(version),
  ipcMain: { handle: (name, handler) => handlers.set(name, handler) },
  start() {
    const input = readline.createInterface({ input: process.stdin });
    input.on("close", () => process.exit(0));
    input.on("line", async line => {
      let message;
      try { message = JSON.parse(line); } catch { return; }
      if (message.type === "hostReply") {
        const request = requests.get(message.id);
        if (request) {
          requests.delete(message.id);
          clearTimeout(request.timer);
          if (message.error) request.reject(new Error(message.error));
          else request.resolve(message.value);
        }
      } else if (message.type === "invoke" && Array.isArray(message.args)) {
        try {
          const handler = handlers.get(message.name);
          if (!handler) throw new Error("Unknown Youtify operation");
          const value = await handler(null, ...message.args);
          send({ type: "reply", id: message.id, value: value ?? null });
        } catch (error) {
          send({ type: "reply", id: message.id, error: error.message });
        }
      }
    });
  }
};

module.exports.emit = (name, value) => {
  if (name === "audio:port") audioPort = value;
  else emit(name, value);
};

if (require.main === module) {
  require("./out/main").startDesktop().catch(error => {
    console.error(error);
    process.exit(1);
  });
}
