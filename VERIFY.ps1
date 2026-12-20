param([string]$ExpectedGPU = '', [switch]$Lighthouse)
. "$PSScriptRoot\scripts\environment.ps1"
if (!(Test-Path 'models\clip-vision.onnx') -or !(Test-Path 'models\clip-text.onnx') -or
    !(Test-Path "$env:PYTHONPATH\tokenizers") -or !(Test-Path "$env:PYTHONPATH\cv2") -or
    !(Test-Path "$env:PYTHONPATH\onnxruntime") -or !(Test-Path "$NodeHome\node.exe") -or
    !(Test-Path 'qa\browser\node_modules\playwright') -or !(Test-Path 'frontend\node_modules\next') -or
    !(Test-Path "$Cache\browsers\chromium-1248\chrome-win64\chrome.exe")) {
    & "$ProjectRoot\SETUP.ps1" -WithTests
}
$env:CORTEX_EXPECT_GPU = $ExpectedGPU
$env:CORTEX_LIGHTHOUSE = [int]$Lighthouse.IsPresent
Invoke-ProjectCommand $env:CORTEX_PYTHON -m pytest backend/tests -q
Invoke-ProjectCommand $env:CORTEX_PYTHON scripts/check_gpu.py
foreach ($check in 'lint', 'typecheck', 'test', 'build') {
    Invoke-ProjectCommand "$NodeHome\npm.cmd" --prefix frontend run $check
}
Invoke-ProjectCommand "$NodeHome\npm.cmd" --prefix qa/browser test
Write-Host 'All required checks passed.'
