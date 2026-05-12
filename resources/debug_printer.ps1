param(
    [string]$PrinterName = "EPSON L18050 Series"
)

Add-Type -AssemblyName System.Drawing

$doc = New-Object System.Drawing.Printing.PrintDocument
$doc.PrinterSettings.PrinterName = $PrinterName

if ($doc.PrinterSettings.IsValid) {
    Write-Host "Printer '$PrinterName' is valid."
    $sizes = @()
    foreach ($size in $doc.PrinterSettings.PaperSizes) {
        $sizes += @{
            Name = $size.PaperName
            Kind = $size.Kind
            Width = $size.Width
            Height = $size.Height
        }
    }
    $sizes | ConvertTo-Json -Depth 2 | Set-Content -Path "debug_printer_output.json" -Encoding UTF8
    Write-Host "Exported to debug_printer_output.json"
} else {
    Write-Error "Printer '$PrinterName' is not valid or not found."
}
