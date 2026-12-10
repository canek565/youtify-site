#!/usr/bin/env bash
set -euo pipefail

root=$(cd -- "$(dirname -- "$0")" && pwd -P)
cache="${XDG_CACHE_HOME:-$HOME/.cache}/youtify-linux"
binary="$root/linux/youtify-linux-$(uname -m)"

if [[ "${1:-}" == --install-ytdlp || "${1:-}" == --install-ytdlp-fast ]]; then
    exec "$root/linux/install-ytdlp.sh" "$@"
fi

if [[ "${1:-}" == --check-runtime ]]; then
    command -v node >/dev/null
    node -e 'process.exit(Number(process.versions.node.split(".")[0]) < 22 ? 1 : 0)'
    [[ -x "$binary" ]]
    if command -v ldd >/dev/null; then
        dependencies=$(ldd "$binary")
        [[ "$dependencies" != *"not found"* ]]
    fi
    exit 0
fi

if ! "$root/youtify-linux.sh" --check-runtime; then
    message='Youtify: проверь архитектуру, Node.js 22+ и системные библиотеки GTK 3 / WebKitGTK 4.1.'
    if command -v zenity >/dev/null; then zenity --error --text="$message"
    elif command -v kdialog >/dev/null; then kdialog --error "$message"
    else printf '%s\n' "$message" >&2
    fi
    exit 1
fi

export YOUTIFY_YTDLP="${YOUTIFY_YTDLP:-$cache/bin/yt-dlp}"
if python3 -c 'import sys; raise SystemExit(sys.version_info < (3, 11))' 2>/dev/null; then
    export YOUTIFY_YTDLP_FAST="${YOUTIFY_YTDLP_FAST:-$cache/bin/yt-dlp-python}"
fi
exec "$binary" "$@"
