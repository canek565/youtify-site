#!/usr/bin/env bash
set -euo pipefail

archive=$(realpath -- "$1")
version="$2"
root=$(cd -- "$(dirname -- "$0")/.." && pwd)
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
tar -xzf "$archive" -C "$stage"
node "$root/scripts/stage-runtime.cjs" "$stage/linux" "$version"
cargo build --release --manifest-path "$root/Cargo.toml"

dest="$stage/package"
mkdir -p "$dest/linux/out/renderer/assets" "$root/dist"
install -m 755 "$root/target/release/youtify-linux" "$dest/linux/youtify-linux-$(uname -m)"
cp -a "$root/runtime" "$dest/linux/runtime"
install -m 644 "$root/runtime/package.json" "$dest/linux/package.json"
install -m 644 "$root/renderer/assets/app-icon-Df4pgHKg.png" "$dest/linux/out/renderer/assets/"
install -m 755 "$root/scripts/youtify-linux.sh" "$dest/youtify-linux.sh"

python3 - "$stage" "$dest" <<'PY'
from pathlib import Path
import sys
source, dest = map(Path, sys.argv[1:])
launcher = (source / "youtify-linux.sh").read_text()
installer = (source / "install-linux.sh").read_text()
head = launcher.split("unset ELECTRON_RUN_AS_NODE", 1)[0].replace("sys.version_info < (3, 10)", "sys.version_info < (3, 11)")
assert 'SHA2-256SUMS' in head
helper = dest / "linux" / "install-ytdlp.sh"
helper.write_text(head + 'exit 2\n')
helper.chmod(0o755)
needle = 'mkdir -p -- "$base/releases" "$data_home/applications"'
assert installer.count(needle) == 1
installer = installer.replace(needle, '"$source_dir/youtify-linux.sh" --check-runtime\n' + needle)
installer = installer.replace("Comment=Музыкальный плеер", "Comment=Music player\nComment[ru]=Музыкальный плеер")
installer = installer.replace("StartupWMClass=Youtify", "StartupWMClass=youtify-linux")
assert "Icon={icon}" in installer
installer = installer.replace("Icon={icon}", "Icon=youtify-linux")
installer = installer.replace('chmod 644 "$entry"', '''icons="$data_home/icons/hicolor/128x128/apps"
mkdir -p -- "$icons"
install -m 644 -- "$release/linux/out/renderer/assets/app-icon-Df4pgHKg.png" "$icons/youtify-linux.png"
touch "$data_home/icons/hicolor"
chmod 644 "$entry"''')
target = dest / "install-linux.sh"
target.write_text(installer)
target.chmod(0o755)
PY

"$dest/youtify-linux.sh" --check-runtime
artifact="$root/dist/Youtify-Linux-$version.tar.gz"
tar -C "$dest" -czf "$artifact" install-linux.sh youtify-linux.sh linux
python3 - "$artifact" <<'PY'
from pathlib import Path
import sys, tarfile
file = Path(sys.argv[1])
limit = 20 * 1024 * 1024
with tarfile.open(file) as archive:
    if file.stat().st_size > limit or sum(entry.size for entry in archive) > limit:
        raise SystemExit("Archive exceeds the existing Linux updater limits.")
PY
sha256sum "$artifact"
