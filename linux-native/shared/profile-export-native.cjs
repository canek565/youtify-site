"use strict";

const fs = require("node:fs");
const file = process.argv[2];
const code = fs.readFileSync(file, "utf8");
const start = code.indexOf('    const baseName = "Youtify-Profile-" + localDate;');
const end = code.indexOf("\n  });", start);
if (start < 0 || end < 0) throw new Error("Profile export handler missing");
const native = `    const architecture = { x64: "x86_64", arm64: "aarch64" }[process.arch];
    const helper = process.platform === "win32"
      ? path.join(__dirname, "..", "youtify-audio-stream.exe")
      : path.join(__dirname, "..", "..", "..", "youtify-linux-" + architecture);
    return new Promise((resolve, reject) => {
      const child = require("node:child_process").execFile(helper, ["--export-profile", directory, localDate],
        { windowsHide: true, timeout: 120000, maxBuffer: 65536 }, (error, stdout) => {
          if (error) reject(error);
          else resolve(stdout.trim());
        });
      child.stdin.on("error", reject);
      child.stdin.end(contents, "utf8");
    });`;
fs.writeFileSync(file, code.slice(0, start) + native + code.slice(end));
