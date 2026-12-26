#!/usr/bin/env bash
set -euo pipefail
id=io.github.canek565.Youtify
case "${1:---check}" in --check|--bundle) ;; --publish) echo "Submit manually according to https://docs.flathub.org/docs/for-app-authors/submission"; exit 2;; *) echo "Usage: $0 [--check|--bundle]"; exit 2;; esac
for tool in git flatpak flatpak-builder appstreamcli desktop-file-validate; do
  command -v "$tool" >/dev/null || { echo "On CachyOS run sudo pacman -S --needed git flatpak flatpak-builder appstream desktop-file-utils"; exit 1; }
done
dest=$(cd -- "$(dirname -- "$0")" && pwd)
work=$(mktemp -d "${TMPDIR:-/tmp}/youtify-build.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
git clone --depth 1 --branch add-youtify https://github.com/canek565/flathub.git "$work/package"
cd "$work/package"
desktop-file-validate "$id.desktop"
appstreamcli validate --no-net "$id.metainfo.xml"
flatpak remote-add --user --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo
flatpak install --user -y --noninteractive flathub org.gnome.Platform//50 org.gnome.Sdk//50 org.freedesktop.Sdk.Extension.node24//25.08
flatpak-builder --user --install --repo="$work/repo" "$work/build" "$id.yml"
flatpak run --command=/app/lib/youtify/youtify-linux.sh "$id" --check-runtime
if [[ ${1:-} == --bundle ]]; then
  flatpak build-bundle "$work/repo" "$work/Youtify.flatpak" "$id"
  cp "$work/Youtify.flatpak" "$dest/Youtify-local-$(uname -m).flatpak"
fi
echo "Run flatpak run $id"
