param(
  [string]$Tag = "",
  [string]$InstallRoot = "$env:USERPROFILE\.t3code-kanban"
)

$ErrorActionPreference = "Stop"
$Repo = "fingerless-527/t3code-kanban"
$FallbackTag = "v0.1.16-kanban.3"
if ([string]::IsNullOrWhiteSpace($Tag)) {
  try {
    $Latest = Invoke-RestMethod -Uri "https://api.github.com/repos/$Repo/releases/latest" -Headers @{ "User-Agent" = "t3code-kanban-installer" }
    $Tag = $Latest.tag_name
  } catch {
    $Tag = $FallbackTag
  }
  if ([string]::IsNullOrWhiteSpace($Tag)) { $Tag = $FallbackTag }
}
$T3Version = ($Tag -split "-kanban\.")[0]
$Asset = "t3code-kanban-dist-$T3Version.zip"
$Url = "https://github.com/$Repo/releases/download/$Tag/$Asset"
$DistDir = Join-Path $InstallRoot "dist"
$PrevDir = Join-Path $InstallRoot "dist.prev"
$IsUpdate = Test-Path $DistDir
$TmpDir = Join-Path ([System.IO.Path]::GetTempPath()) ("t3code-kanban-" + [System.Guid]::NewGuid().ToString("N"))

try {
  New-Item -ItemType Directory -Force -Path $TmpDir | Out-Null
  New-Item -ItemType Directory -Force -Path $InstallRoot | Out-Null

  $ZipPath = Join-Path $TmpDir $Asset
  Write-Host "Downloading $Asset ($Tag)..."
  Invoke-WebRequest -Uri $Url -OutFile $ZipPath

  $UnpackDir = Join-Path $TmpDir "unpacked"
  Expand-Archive -Path $ZipPath -DestinationPath $UnpackDir -Force

  if (Test-Path (Join-Path $UnpackDir "index.html")) {
    $SrcDir = $UnpackDir
  } elseif (Test-Path (Join-Path $UnpackDir "dist\index.html")) {
    $SrcDir = Join-Path $UnpackDir "dist"
  } else {
    throw "index.html not found inside downloaded archive."
  }

  if (Test-Path $PrevDir) { Remove-Item -Recurse -Force $PrevDir }
  if (Test-Path $DistDir) { Move-Item -Path $DistDir -Destination $PrevDir }
  Move-Item -Path $SrcDir -Destination $DistDir

  Write-Host ""
  Write-Host "Done! T3 Code Kanban ($Tag) is ready at:"
  Write-Host "  $DistDir"
  Write-Host ""
  if ($IsUpdate) {
    Write-Host "Updated in place (previous version backed up to $PrevDir)."
    Write-Host "Just press Ctrl+R in T3 Code to reload - no need to re-trust."
  } else {
    Write-Host "Next step in T3 Code:"
    Write-Host "  1. Open menu: View -> Use Custom Frontend..."
    Write-Host "  2. Choose folder: $DistDir"
    Write-Host "  3. Click Trust & Use"
  }
} finally {
  if (Test-Path $TmpDir) { Remove-Item -Recurse -Force $TmpDir }
}
