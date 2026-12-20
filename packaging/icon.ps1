# Encode the approved, unmodified master as PNG frames for Windows and WebView2.
$ErrorActionPreference='Stop'
Add-Type -AssemblyName PresentationCore,WindowsBase
$source=Join-Path (Split-Path $PSScriptRoot) 'src'
$master=[Windows.Media.Imaging.BitmapFrame]::Create([uri](Join-Path $source 'brand-master.png'))
function ConvertTo-BrandPng([int]$size) {
    $visual=[Windows.Media.DrawingVisual]::new()
    [Windows.Media.RenderOptions]::SetBitmapScalingMode($visual,'HighQuality')
    $scale=$size/[math]::Max($master.PixelWidth,$master.PixelHeight)
    $w=$master.PixelWidth*$scale
    $h=$master.PixelHeight*$scale
    $context=$visual.RenderOpen()
    $context.DrawImage($master,[Windows.Rect]::new((($size-$w)/2),(($size-$h)/2),$w,$h))
    $context.Close()
    $bitmap=[Windows.Media.Imaging.RenderTargetBitmap]::new($size,$size,96,96,[Windows.Media.PixelFormats]::Pbgra32)
    $bitmap.Render($visual)
    $png=[Windows.Media.Imaging.PngBitmapEncoder]::new()
    $png.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($bitmap))
    $buffer=[IO.MemoryStream]::new()
    try { $png.Save($buffer); return ,$buffer.ToArray() } finally { $buffer.Dispose() }
}
[IO.File]::WriteAllBytes((Join-Path $source 'ui\brand.png'),(ConvertTo-BrandPng 144))
$sizes=16,20,24,32,40,48,64,96,128,256
$frames=@{}
$stream=[IO.MemoryStream]::new()
$writer=[IO.BinaryWriter]::new($stream)
try {
    $writer.Write([uint16]0)
    $writer.Write([uint16]1)
    $writer.Write([uint16]$sizes.Count)
    $offset=6+16*$sizes.Count
    foreach($size in $sizes) {
        $frames[$size]=ConvertTo-BrandPng $size
        $writer.Write([byte]($size%256))
        $writer.Write([byte]($size%256))
        $writer.Write([uint16]0)
        $writer.Write([uint16]1)
        $writer.Write([uint16]32)
        $writer.Write([int]$frames[$size].Length)
        $writer.Write([int]$offset)
        $offset+=$frames[$size].Length
    }
    foreach($size in $sizes) { $writer.Write([byte[]]$frames[$size]) }
    [IO.File]::WriteAllBytes((Join-Path $source 'studio.ico'),$stream.ToArray())
} finally { $writer.Dispose() }
