Add-Type -AssemblyName System.Drawing
$artocordIconRoot = Join-Path $PSScriptRoot '../assets'
$artocordSource = [Drawing.Image]::FromFile((Join-Path $artocordIconRoot 'icon.png'))
$artocordFrames = @()
try {
    foreach ($size in @(16, 32, 48, 64, 128, 256)) {
        $bitmap = [Drawing.Bitmap]::new($size, $size, [Drawing.Imaging.PixelFormat]::Format32bppArgb)
        $graphics = [Drawing.Graphics]::FromImage($bitmap)
        $stream = [IO.MemoryStream]::new()
        try {
            $graphics.Clear([Drawing.Color]::Transparent)
            $graphics.CompositingMode = [Drawing.Drawing2D.CompositingMode]::SourceCopy
            $graphics.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
            $graphics.DrawImage($artocordSource, 0, 0, $size, $size)
            $bitmap.Save($stream, [Drawing.Imaging.ImageFormat]::Png)
            $artocordFrames += @{ Size = $size; Bytes = $stream.ToArray() }
        } finally { $graphics.Dispose(); $bitmap.Dispose(); $stream.Dispose() }
    }
} finally { $artocordSource.Dispose() }
$iconStream = [IO.MemoryStream]::new()
$writer = [IO.BinaryWriter]::new($iconStream)
try {
    $writer.Write([uint16]0); $writer.Write([uint16]1); $writer.Write([uint16]$artocordFrames.Count)
    $offset = 6 + 16 * $artocordFrames.Count
    foreach ($frame in $artocordFrames) {
        $dimension = if ($frame.Size -eq 256) { 0 } else { $frame.Size }
        $writer.Write([byte]$dimension); $writer.Write([byte]$dimension); $writer.Write([byte]0); $writer.Write([byte]0)
        $writer.Write([uint16]1); $writer.Write([uint16]32); $writer.Write([uint32]$frame.Bytes.Length); $writer.Write([uint32]$offset)
        $offset += $frame.Bytes.Length
    }
    foreach ($frame in $artocordFrames) { $writer.Write([byte[]]$frame.Bytes) }
    [IO.File]::WriteAllBytes((Join-Path $artocordIconRoot 'icon.ico'), $iconStream.ToArray())
    [IO.File]::WriteAllBytes((Join-Path $artocordIconRoot 'icon.png'), $artocordFrames[-1].Bytes)
} finally { $writer.Dispose(); $iconStream.Dispose() }
Write-Output 'Created six-size Windows icon and a 256px transparent PNG.'
