param([switch]$Publish)
$ErrorActionPreference = 'Stop'
$mode = if ($Publish) { '--publish' } else { '--check' }
$script = Join-Path $PSScriptRoot 'publish-youtify.sh'
if (!(Test-Path -LiteralPath $script)) { throw 'Keep publish-youtify.sh next to this script.' }
$linuxPath = (wsl.exe -d Debian --exec wslpath -a ($script.Replace('\','/'))).Trim()
if ($LASTEXITCODE -ne 0 -or !$linuxPath) { throw 'Cannot locate script in Debian WSL.' }
if ($Publish) {
    wsl.exe -d Debian --exec bash -lc 'command -v gh >/dev/null'
    if ($LASTEXITCODE -ne 0) {
        wsl.exe -d Debian -u root --exec apt-get install -y gh
        if ($LASTEXITCODE -ne 0) { throw 'Install gh in WSL Debian.' }
    }
    wsl.exe -d Debian --exec gh auth status --hostname github.com
    if ($LASTEXITCODE -ne 0) {
        wsl.exe -d Debian --exec gh auth login --hostname github.com --web --git-protocol https
        if ($LASTEXITCODE -ne 0) { throw 'GitHub authentication required.' }
    }
}
wsl.exe -d Debian --exec bash $linuxPath $mode
exit $LASTEXITCODE
