# Scans poses/2..6, media/sounds and media/images, and rewrites those lists in data.json.
# Shortcut keys and pop-ups already in data.json are kept.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$file = Join-Path $root 'data.json'
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Get-Rel($dir, $ext) {
  $full = Join-Path $root $dir
  if (-not (Test-Path -LiteralPath $full)) { New-Item -ItemType Directory -Force $full | Out-Null }
  Get-ChildItem -LiteralPath $full -File | Where-Object { $ext -contains $_.Extension.ToLower() } |
    Sort-Object Name | ForEach-Object { "$dir/$($_.Name)" }
}

$pic = '.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif'
$vid = '.mp4', '.webm', '.mov', '.m4v'
$snd = '.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac'

$old = $null
if (Test-Path -LiteralPath $file) { $old = [IO.File]::ReadAllText($file, $utf8) | ConvertFrom-Json }

$names = @{}
if ($old -and $old.songs) { foreach ($s in $old.songs) { if ($s.file) { $names[$s.file] = $s.name } } }

$songs = @(Get-Rel 'media/sounds' $snd | ForEach-Object {
  $n = $names[$_]
  if (-not $n) { $n = [IO.Path]::GetFileNameWithoutExtension($_) }
  [pscustomobject]@{ name = $n; file = $_ }
})
$images = @(Get-Rel 'media/images' ($pic + $vid))
$poses = [ordered]@{}
foreach ($g in 2..6) { $poses["$g"] = @(Get-Rel "poses/$g" $pic) }

$keys = [pscustomobject]@{}
if ($old -and $old.keys) { $keys = $old.keys }
$popups = @()
if ($old -and $old.popups) { $popups = @($old.popups) }

$out = [ordered]@{ keys = $keys; popups = $popups; songs = $songs; images = $images; poses = $poses }
[IO.File]::WriteAllText($file, ($out | ConvertTo-Json -Depth 10) + "`n", $utf8)

Write-Host "data.json updated"
Write-Host ("songs: {0}   pop-up images: {1}" -f $songs.Count, $images.Count)
foreach ($g in 2..6) { Write-Host ("poses for {0} people: {1}" -f $g, $poses["$g"].Count) }
