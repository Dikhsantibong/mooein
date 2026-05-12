param(
    [string]$ImagePath,
    [string]$PrinterName = ""
)

Add-Type -AssemblyName System.Drawing

$doc = New-Object System.Drawing.Printing.PrintDocument

if ($PrinterName -ne "") {
    $doc.PrinterSettings.PrinterName = $PrinterName
}

# Find A3 Paper Size
$paperSize = $null
foreach ($size in $doc.PrinterSettings.PaperSizes) {
    if ($size.Kind -eq "A3" -or $size.PaperName -like "*A3*") {
        $paperSize = $size
        break
    }
}

if ($paperSize) {
    $doc.DefaultPageSettings.PaperSize = $paperSize
    Write-Host "Found A3 Paper Size in Driver: $($paperSize.PaperName)"
} else {
    Write-Host "Warning: A3 Paper Size NOT found in driver. Attempting to force Standard A3 ID (Kind=8)."
    # Create a dummy paper size and force its Kind to 8 (A3 standard)
    $a3Size = New-Object System.Drawing.Printing.PaperSize("A3 Forced", 1169, 1654)
    $a3Size.RawKind = 8 # Standard Windows ID for A3
    $doc.DefaultPageSettings.PaperSize = $a3Size
}

# Set Margins to 0
$doc.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(0, 0, 0, 0)
$doc.OriginAtMargins = $true # Treat 0,0 as top-left of page

# Print Handler
$doc.add_PrintPage({
    param($sender, $e)
    
    $img = [System.Drawing.Image]::FromFile($ImagePath)
    
    # Force draw to full page bounds (A3: ~1169 x 1654 in 1/100 inch)
    # Using PageBounds ensures we target the defined paper size dimensions
    $rect = New-Object System.Drawing.RectangleF(0, 0, $e.PageBounds.Width, $e.PageBounds.Height)
    
    # Set High Quality Interpolation
    $e.Graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $e.Graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $e.Graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $e.Graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality

    # Draw without scaling interpolation issues if possible, but Fit is safer
    $e.Graphics.DrawImage($img, $rect)
    $img.Dispose()
})

try {
    $doc.Print()
    Write-Host "Print job sent successfully."
} catch {
    Write-Error "Failed to print: $_"
    exit 1
}
