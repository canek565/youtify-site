param(
    [Parameter(Mandatory = $true)][string]$Installer,
    [Parameter(Mandatory = $true)][string[]]$Patches,
    [string]$Notes = ''
)

$ErrorActionPreference = 'Stop'
$file = Get-Item -LiteralPath $Installer
$version = $file.VersionInfo.FileVersion.Trim()
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Invalid Youtify installer version.' }
if ($file.Length -le 0 -or $file.Length -gt 100MB) { throw 'Unsupported installer size.' }

$releasePath = "downloads/v$version/Youtify-Setup.exe"
$download = "https://raw.githubusercontent.com/canek565/youtify-site/master/$releasePath"
$destination = Join-Path $PSScriptRoot $releasePath
$sha256 = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
New-Item -ItemType Directory -Path (Split-Path -Parent $destination) -Force | Out-Null
if (Test-Path -LiteralPath $destination) {
    if ((Get-FileHash -LiteralPath $destination -Algorithm SHA256).Hash.ToLowerInvariant() -ne $sha256) {
        throw 'This release version already contains a different installer.'
    }
} else {
    Copy-Item -LiteralPath $file.FullName -Destination $destination
}

$entries = foreach ($patch in $Patches) {
    $patchFile = Get-Item -LiteralPath $patch
    if ($patchFile.Name -notmatch '^Youtify-Update-from-(\d+\.\d+\.\d+)\.exe$') { throw 'Invalid patch filename.' }
    $baseVersion = $Matches[1]
    if ([version]$baseVersion -ge [version]$version -or $patchFile.VersionInfo.FileVersion.Trim() -ne $version) { throw 'Patch versions do not match.' }
    $patchPath = "downloads/v$version/$($patchFile.Name)"
    $patchDestination = Join-Path $PSScriptRoot $patchPath
    $patchHash = (Get-FileHash -LiteralPath $patchFile.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    if (Test-Path -LiteralPath $patchDestination) {
        if ((Get-FileHash -LiteralPath $patchDestination -Algorithm SHA256).Hash.ToLowerInvariant() -ne $patchHash) { throw 'This release already contains a different patch.' }
    } else {
        Copy-Item -LiteralPath $patchFile.FullName -Destination $patchDestination
    }
    [ordered]@{ from = $baseVersion; url = "https://youtify-site.vercel.app/$patchPath"; sha256 = $patchHash; size = $patchFile.Length }
}
$patchesForRelease = @($entries | Sort-Object { [version]$_['from'] } -Descending)
$existing = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'update.json') | ConvertFrom-Json
$manifest = [ordered]@{
    android = $existing.android
    linux = $existing.linux
    version = $version
    target = 'windows-native'
    url = $patchesForRelease[0].url
    patches = $patchesForRelease
    notes = $Notes
}
$manifest | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $PSScriptRoot 'update.json') -Encoding UTF8
$configFile = Join-Path $PSScriptRoot 'downloads-config.js'
$config = [IO.File]::ReadAllText($configFile)
$config = [regex]::Replace($config, '("installer":\s*)"[^"]+"', '$1"' + $download + '"')
[IO.File]::WriteAllText($configFile, $config)
$appFile = Join-Path $PSScriptRoot 'app.js'
$app = [IO.File]::ReadAllText($appFile)
$pattern = '(installer:\s*)[''"][^''"]+Youtify-Setup\.exe[''"]'
if (![regex]::IsMatch($app, $pattern)) { throw 'Could not find fallback installer URL.' }
$app = [regex]::Replace($app, $pattern, '$1"' + $download + '"')
[IO.File]::WriteAllText($appFile, $app)
Write-Output $download