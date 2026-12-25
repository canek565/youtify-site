#!/usr/bin/env bash
set -euo pipefail
id=io.github.canek565.Youtify
branch=add-youtify
mode=${1:---check}
case "$mode" in --publish|--check) ;; *) echo "Usage: $0 [--check|--publish]"; exit 2;; esac
for tool in git flatpak flatpak-builder appstreamcli desktop-file-validate; do
  command -v "$tool" >/dev/null || { echo "Missing $tool. On CachyOS run sudo pacman -S --needed git flatpak flatpak-builder appstream desktop-file-utils github-cli"; exit 1; }
done
if [[ $mode == --publish ]]; then
  [[ $(gh api user --jq .login) == canek565 ]] || { echo "Run gh auth login or gh auth switch --user canek565"; exit 1; }
fi
work=$(mktemp -d)
git clone --depth 1 --branch "$branch" https://github.com/canek565/flathub.git "$work/package"
cd "$work/package"
desktop-file-validate "$id.desktop"
appstreamcli validate --no-net "$id.metainfo.xml"
flatpak remote-add --user --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo
flatpak install --user -y --noninteractive flathub org.gnome.Platform//50 org.gnome.Sdk//50 org.freedesktop.Sdk.Extension.node24//25.08
flatpak-builder --user --install --repo="$work/repo" "$work/build" "$id.yml"
flatpak run --command=/app/lib/youtify/youtify-linux.sh "$id" --check-runtime
echo "Run flatpak run $id to test Youtify"
if [[ $mode == --publish ]]; then
  existing=$(gh pr list --repo flathub/flathub --author canek565 --base new-pr --head "$branch" --json url --jq '.[0].url')
  if [[ -n $existing ]]; then echo "$existing"; exit 0; fi
  gh pr create --repo flathub/flathub --base new-pr --head "canek565:$branch" --title "Add $id" --body "Youtify music player. Upstream submission by canek565. Packages the published Linux binaries. Redistribution permission is in LICENSE. Built and launch-tested on x86_64. Updates are managed by Flatpak."
fi
