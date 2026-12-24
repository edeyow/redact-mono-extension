# Checks the extension and builds redact-mono-extension.zip for the Chrome Web Store and GitHub releases.
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$Zip = Join-Path $Root 'redact-mono-extension.zip'
$Ship = 'manifest.json', 'background.js', 'content.js', 'defaults.js', 'shadow-main.js', 'font.css',
        'popup.html', 'popup.css', 'popup.js', 'test.html', 'test.js', 'LICENSE', 'fonts', 'icons'

$problems = @()
$manifest = Get-Content "$Root\manifest.json" -Raw -Encoding UTF8 | ConvertFrom-Json

# Limits the store enforces on upload
if ($manifest.name.Length -gt 75) { $problems += "The name has $($manifest.name.Length) characters, the store allows 75." }
if ($manifest.description.Length -gt 132) { $problems += "The description has $($manifest.description.Length) characters, the store allows 132." }
if ($manifest.version -notmatch '^\d+(\.\d+){0,3}$') { $problems += "'$($manifest.version)' is not a valid version." }

# Everything the manifest and the pages point at has to be in the zip
$used = @($manifest.background.service_worker, $manifest.action.default_popup)
$used += $manifest.content_scripts | ForEach-Object { $_.js; $_.css }
$used += $manifest.icons.PSObject.Properties.Value
foreach ($page in $Ship -like '*.html') {
    $used += [regex]::Matches((Get-Content "$Root\$page" -Raw), '(?:src|href)="(?!https?:|#)([^"]+)"') | ForEach-Object { $_.Groups[1].Value }
}
foreach ($sheet in $Ship -like '*.css') {
    $used += [regex]::Matches((Get-Content "$Root\$sheet" -Raw), '(fonts/[\w-]+\.woff2)') | ForEach-Object { $_.Groups[1].Value }
}
foreach ($file in $used | Where-Object { $_ } | Sort-Object -Unique) {
    if (-not (Test-Path "$Root\$file")) { $problems += "$file is missing." }
    elseif ($Ship -notcontains ($file -split '/')[0]) { $problems += "$file is used but not on the list of files to ship." }
}
Add-Type -AssemblyName System.Drawing
foreach ($icon in $manifest.icons.PSObject.Properties | Where-Object { Test-Path "$Root\$($_.Value)" }) {
    $image = [System.Drawing.Image]::FromFile("$Root\$($icon.Value)")
    if ("$($image.Width)x$($image.Height)" -ne "$($icon.Name)x$($icon.Name)") { $problems += "$($icon.Value) is $($image.Width)x$($image.Height)." }
    $image.Dispose()
}

# 1.0.0 went out with an older font than the one in redact-mono. Never again.
$FontRepo = Join-Path (Split-Path -Parent $Root) 'redact-mono'
foreach ($font in Get-ChildItem "$Root\fonts\*.woff2") {
    $source = "$FontRepo\dist\$($font.Name)"
    if ((Test-Path $source) -and (Get-FileHash $source).Hash -ne (Get-FileHash $font.FullName).Hash) {
        $problems += "$($font.Name) is not the one in redact-mono/dist. Run scripts\sync-font.bat."
    }
}

if ($problems) {
    $problems | ForEach-Object { Write-Host "  - $_" -ForegroundColor Red }
    Write-Host "Not packaged." -ForegroundColor Red
    exit 1
}

Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
if (Test-Path $Zip) { Remove-Item $Zip }
$archive = [System.IO.Compression.ZipFile]::Open($Zip, 'Create')
foreach ($entry in $Ship) {
    # Only go into folders. With -Recurse, a file name finds every file of that name, in tests\node_modules too.
    $item = Get-Item "$Root\$entry"
    $files = if ($item.PSIsContainer) { Get-ChildItem $item.FullName -Recurse -File } else { $item }
    foreach ($file in $files) {
        # Forward slashes, or the folders are lost on Mac and Linux
        $name = $file.FullName.Substring($Root.Length + 1).Replace('\', '/')
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $file.FullName, $name, 'Optimal') | Out-Null
        Write-Host "  $name"
    }
}
$archive.Dispose()

# Open the finished zip and make sure nothing got in that isn't on the list
$folders = $Ship | Where-Object { Test-Path "$Root\$_" -PathType Container }
$archive = [System.IO.Compression.ZipFile]::OpenRead($Zip)
$strays = $archive.Entries | ForEach-Object { $_.FullName } | Where-Object { $_ -notin $Ship -and ($_ -split '/')[0] -notin $folders }
$archive.Dispose()
if ($strays) {
    Remove-Item $Zip
    $strays | ForEach-Object { Write-Host "  - $_ is not on the list of files to ship." -ForegroundColor Red }
    Write-Host "Not packaged." -ForegroundColor Red
    exit 1
}
Write-Host "$($manifest.name) $($manifest.version): $Zip ($([math]::Round((Get-Item $Zip).Length / 1KB)) KB)" -ForegroundColor Green
