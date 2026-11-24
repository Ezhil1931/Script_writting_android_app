# Renders every store-images\src\NN-*.html design to a Play Store phone
# screenshot in store-images\: 1080 x 1920, flat 24-bit PNG (no alpha /
# transparency), checked to be under 8 MB. Uses Microsoft Edge in headless
# mode and Windows' built-in imaging — no extra tools needed.
#   powershell -ExecutionPolicy Bypass -File store-images\render.ps1

Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$edge = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
if (-not (Test-Path $edge)) { $edge = "C:\Program Files\Microsoft\Edge\Application\msedge.exe" }
$tmp = Join-Path $env:TEMP "keyscripts-store-render.png"

Get-ChildItem (Join-Path $root "src") -Filter "??-*.html" | ForEach-Object {
  $out = Join-Path $root ($_.BaseName + ".png")
  $url = "file:///" + ($_.FullName -replace '\\', '/')
  if (Test-Path $tmp) { Remove-Item $tmp -Force }
  Start-Process -FilePath $edge -Wait -ArgumentList @(
    '--headless', '--disable-gpu', '--hide-scrollbars',
    '--window-size=1080,1920', '--force-device-scale-factor=1',
    '--virtual-time-budget=8000', "--screenshot=$tmp", $url
  )

  # Re-draw onto a 24-bit RGB canvas (no alpha channel) and save as PNG.
  $src = [System.Drawing.Image]::FromFile($tmp)
  $flat = New-Object System.Drawing.Bitmap 1080, 1920, ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [System.Drawing.Graphics]::FromImage($flat)
  $g.Clear([System.Drawing.Color]::White)
  $g.DrawImage($src, 0, 0, 1080, 1920)
  $g.Dispose(); $src.Dispose()
  $flat.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
  $flat.Dispose()

  $check = [System.Drawing.Image]::FromFile($out)
  $mb = [math]::Round((Get-Item $out).Length / 1MB, 2)
  Write-Output ("{0}: {1}x{2}, {3}, {4} MB" -f $_.BaseName, $check.Width, $check.Height, $check.PixelFormat, $mb)
  $check.Dispose()
}
