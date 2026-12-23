#!/usr/bin/env pwsh
<#
.SYNOPSIS
    Syncs the compiled RedactMono-Regular.woff2 and OFL.txt from ../redact-mono into fonts/.
#>
$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
$FontRepo = Join-Path (Split-Path -Parent $Root) "redact-mono"
$SrcWoff2 = Join-Path $FontRepo "dist\RedactMono-Regular.woff2"
$SrcOfl = Join-Path $FontRepo "OFL.txt"
$DstDir = Join-Path $Root "fonts"

if (-not (Test-Path $SrcWoff2)) {
    throw "Source font not found at $SrcWoff2. Build ../redact-mono first."
}
if (-not (Test-Path $SrcOfl)) {
    throw "Source OFL license not found at $SrcOfl."
}

New-Item -ItemType Directory -Force -Path $DstDir | Out-Null
Copy-Item -Path $SrcWoff2 -Destination (Join-Path $DstDir "RedactMono-Regular.woff2") -Force
Copy-Item -Path $SrcOfl -Destination (Join-Path $DstDir "OFL.txt") -Force

$Size = (Get-Item (Join-Path $DstDir "RedactMono-Regular.woff2")).Length
Write-Host "Synced RedactMono-Regular.woff2 ($Size bytes) and OFL.txt into fonts/."
