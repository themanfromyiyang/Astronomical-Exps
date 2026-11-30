# Read only the visible input pane in memory. No desktop captures are saved.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing, System.Runtime.WindowsRuntime
$null = [Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.SoftwareBitmap,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
$null = [Windows.Media.Ocr.OcrResult,Windows.Foundation,ContentType=WindowsRuntime]
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetGenericArguments().Count -eq 1 -and
    $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1
function Wait-WinRT($operation, [Type]$type) {
    $task = $asTask.MakeGenericMethod($type).Invoke($null, @($operation))
    return $task.GetAwaiter().GetResult()
}
$rect = & (Join-Path $PSScriptRoot 'show-touch-keyboard.ps1') -Bounds
$width = $rect[2] - $rect[0]
$height = $rect[3] - $rect[1]
if ($width -le 0 -or $height -le 0) { throw 'Windows touch keyboard is hidden.' }
$bitmap = [Drawing.Bitmap]::new($width, $height)
$graphics = [Drawing.Graphics]::FromImage($bitmap)
$memory = [IO.MemoryStream]::new()
try {
    $graphics.CopyFromScreen($rect[0], $rect[1], 0, 0, $bitmap.Size)
    $bitmap.Save($memory, [Drawing.Imaging.ImageFormat]::Png)
    $memory.Position = 0
    $stream = [IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream($memory)
    $decoder = Wait-WinRT ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $pixels = Wait-WinRT ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
    if (!$engine) { throw 'Windows OCR language support is required to verify the number keys.' }
    $result = Wait-WinRT ($engine.RecognizeAsync($pixels)) ([Windows.Media.Ocr.OcrResult])
    $digits = @{}
    $letters = 0
    foreach ($line in $result.Lines) {
        foreach ($word in $line.Words) {
            if ($word.Text -match '^[0-9]$') { $digits[$word.Text] = $true }
            if ($word.Text -match '^[a-z]$') { $letters++ }
        }
    }
    if ($digits.Count -lt 8 -or $letters -ge 5) {
        throw "Numeric layout unconfirmed ($($digits.Count) distinct digit keys, $letters alphabet keys)."
    }
} finally {
    if ($pixels) { $pixels.Dispose() }
    if ($stream) { $stream.Dispose() }
    $memory.Dispose()
    $graphics.Dispose()
    $bitmap.Dispose()
}
