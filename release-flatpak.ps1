param([switch]$Bundle,[switch]$Publish)
$ErrorActionPreference = 'Stop'
if ($Publish) {throw 'Flathub requires manual submission. Use -Bundle to build a local package.'}
$mode = if ($Bundle) { '--bundle' } else { '--check' }
$script = Join-Path $PSScriptRoot 'publish-youtify.sh'
if (!(Test-Path -LiteralPath $script)) { throw 'Keep publish-youtify.sh next to this script.' }
$linuxPath = (wsl.exe -d Debian --exec wslpath -a ($script.Replace('\','/'))).Trim()
if ($LASTEXITCODE -ne 0 -or !$linuxPath) { throw 'Cannot locate script in Debian WSL.' }
wsl.exe -d Debian --exec bash $linuxPath $mode
exit $LASTEXITCODE
