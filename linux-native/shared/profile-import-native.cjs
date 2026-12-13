"use strict";

const fs = require("node:fs");
const [backend, renderer, bridge] = process.argv.slice(2);
function patch(file, edit) {
  const source = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
  const result = edit(source);
  if (result === source) throw new Error("Profile import integration missing in " + file);
  fs.writeFileSync(file, result);
}

patch(backend, source => source.replace('  desktop.ipcMain.handle("profile:export",', `  desktop.ipcMain.handle("profile:import", async (_event, title) => {
    const selection = await desktop.dialog.showOpenDialog({ title: typeof title === "string" ? title.slice(0, 100) : "Open profile backup" });
    const input = selection?.filePaths?.[0];
    if (!input) return null;
    const architecture = { x64: "x86_64", arm64: "aarch64" }[process.arch];
    const helper = process.platform === "win32"
      ? path.join(__dirname, "..", "youtify-audio-stream.exe")
      : path.join(__dirname, "..", "..", "..", "youtify-linux-" + architecture);
    return new Promise((resolve, reject) => {
      require("node:child_process").execFile(helper, ["--import-profile", input],
        { windowsHide: true, timeout: 120000, encoding: "buffer", maxBuffer: 10 * 1024 * 1024 + 1 },
        (error, stdout) => error ? reject(error) : resolve(stdout.toString("base64")));
    });
  });
  desktop.ipcMain.handle("profile:export",`));

const ipc = bridge.endsWith("native-bridge.js") ? "ipcRenderer" : "electron.ipcRenderer";
patch(bridge, source => source.replace("  saveProfileBackup:",
  '  readProfileBackup: title => ' + ipc + '.invoke("profile:import", title),\n  saveProfileBackup:'));
patch(renderer, source => {
  const start = source.indexOf("function ProfileBackupControls(");
  const end = source.indexOf("\nconst SOUNDCLOUD_WIDGET_ORIGIN", start);
  if (start < 0 || end < 0) throw new Error("Profile controls missing");
  const controls = source.slice(start, end)
    .replace("  const picker = reactExports.useRef(null);\n", "")
    .replace(`  const restore = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;`, "  const restore = async () => {")
    .replace(`      if (file.size > maxBackupBytes) throw new Error("Profile backup is too large");
      const backup = parseProfileBackup(await file.text());`, `      const encoded = await api.readProfileBackup(tr("Открыть файл профиля"));
      if (encoded === null) return;
      const bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
      const backup = parseProfileBackup(new TextDecoder().decode(bytes));`)
    .replaceAll("onClick: () => picker.current?.click()", "onClick: restore")
    .replace(/^ *jsxRuntimeExports\.jsx\("input", \{ type: "file", accept: "\.json,application\/json", hidden: true, ref: picker, onChange: restore \}\),\n/gm, "");
  if (controls.includes("picker.") || !controls.includes("api.readProfileBackup")) throw new Error("Profile restore patch incomplete");
  return (source.slice(0, start) + controls + source.slice(end)).replace("parseProfileBackup, maxBackupBytes, restoreProfileBackup", "parseProfileBackup, restoreProfileBackup");
});
