const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const archive = process.argv[2];
const match = archive && /^Youtify-Linux-(\d+\.\d+\.\d+(?:\.\d+)?)\.tar\.gz$/.exec(path.basename(archive));
if (!match) throw Error('Usage: node make-installer.cjs Youtify-Linux-VERSION.tar.gz');
const data = fs.readFileSync(archive);
const digest = crypto.createHash('sha256').update(data).digest('hex');
const script = fs.readFileSync(path.join(__dirname, 'installer.sh.in'), 'utf8')
  .replace(/\r\n/g, '\n').trimEnd().replace('__VERSION__', match[1]).replace('__SHA256__', digest);
const output = archive.replace(/\.tar\.gz$/, '.run');
fs.writeFileSync(output, Buffer.concat([Buffer.from(script + '\n'), data]), {mode: 0o755});
console.log(output);
