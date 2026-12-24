$ErrorActionPreference = "Stop"
$folder = Split-Path -Parent $MyInvocation.MyCommand.Path
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/google/fonts/main/ofl/cairo/Cairo%5Bslnt%2Cwght%5D.ttf" -OutFile (Join-Path $folder "Cairo-Regular.ttf")
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/google/fonts/main/ofl/cairo/OFL.txt" -OutFile (Join-Path $folder "OFL.txt")
$fonts = @{
  "Tajawal.ttf" = "ofl/tajawal/Tajawal-Regular.ttf"
  "Almarai.ttf" = "ofl/almarai/Almarai-Regular.ttf"
  "IBMPlexSansArabic.ttf" = "ofl/ibmplexsansarabic/IBMPlexSansArabic-Regular.ttf"
  "Changa.ttf" = "ofl/changa/Changa%5Bwght%5D.ttf"
  "Amiri.ttf" = "ofl/amiri/Amiri-Regular.ttf"
}
foreach ($entry in $fonts.GetEnumerator()) { Invoke-WebRequest -Uri "https://raw.githubusercontent.com/google/fonts/main/$($entry.Value)" -OutFile (Join-Path $folder $entry.Key) }
Write-Host "Six Arabic fonts and SIL OFL license downloaded for WPF resource embedding."
