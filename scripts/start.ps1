param([switch]$NoBrowser)
. "$PSScriptRoot\environment.ps1"
if (!(Test-Path 'models\clip-vision.onnx') -or !(Test-Path 'models\clip-text.onnx') -or
    !(Test-Path "$env:PYTHONPATH\tokenizers") -or !(Test-Path "$env:PYTHONPATH\cv2") -or
    !(Test-Path $env:CORTEX_PYTHON) -or !(Test-Path "$env:PYTHONPATH\onnxruntime") -or
    !(Test-Path 'frontend\out\studio.html') -or !(Test-Path "$Cache\browsers\chromium-1248\chrome-win64\chrome.exe")) {
    & "$ProjectRoot\SETUP.ps1"
}
$flags = @()
if ($NoBrowser) { $flags += '--no-browser' }
& $env:CORTEX_PYTHON -m backend.launch @flags
exit $LASTEXITCODE
