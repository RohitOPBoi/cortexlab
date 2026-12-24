param([switch]$WithTests)
. "$PSScriptRoot\scripts\environment.ps1"
function Get-VerifiedArchive($Url, $File, $Hash) {
    if (!(Test-Path -LiteralPath $File) -or (Get-FileHash -LiteralPath $File).Hash -ne $Hash) {
        Invoke-ProjectCommand curl.exe -fSL --retry 2 $Url -o $File
    }
    if ((Get-FileHash -LiteralPath $File).Hash -ne $Hash) { throw "Archive checksum mismatch for $File" }
}

if (!(Test-Path "$NodeHome\node.exe")) {
    Get-VerifiedArchive 'https://nodejs.org/dist/v24.15.0/node-v24.15.0-win-x64.zip' "$Cache\node.zip" 'CC5149EABD53779CE1E7BDC5401643622D0C7E6800ADE18928A767E940BB0E62'
    Invoke-ProjectCommand tar.exe -xf "$Cache\node.zip" -C $Runtime
}
if (!(Test-Path $env:CORTEX_PYTHON)) {
    Get-VerifiedArchive 'https://releases.astral.sh/github/python-build-standalone/releases/download/20260807/cpython-3.12.13%2B20260807-x86_64-pc-windows-msvc-install_only_stripped.tar.gz' "$Cache\python.tar.gz" '18BCC65B17921806B72CDC88BCF000BF67A2C99A8FC381FE1629F2B9BA56858D'
    New-Item -ItemType Directory -Force $PythonHome | Out-Null
    Invoke-ProjectCommand tar.exe -xf "$Cache\python.tar.gz" -C $PythonHome --strip-components 1
}
$lock = 'backend\requirements-windows.lock'
$stamp = Join-Path $Runtime 'requirements.sha256'
if (!(Test-Path $stamp) -or !(Test-Path "$env:PYTHONPATH\onnxruntime") -or (Get-Content $stamp) -ne (Get-FileHash $lock).Hash) {
    Invoke-ProjectCommand $env:CORTEX_PYTHON -m pip install --only-binary=:all: --target $env:PYTHONPATH --upgrade -r $lock
    (Get-FileHash $lock).Hash | Set-Content $stamp -Encoding ascii
}
$modelBase = 'https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/main/onnx'
Get-VerifiedArchive "$modelBase/vision_model.onnx" 'models/clip-vision.onnx' 'fd6e1402a588279d1723c7534d4bcba5bc0b14b47dfab0e46f8c47b8270d7d40'
Get-VerifiedArchive "$modelBase/text_model_quantized.onnx" 'models/clip-text.onnx' '73baab855d406190da9faa498cfedf65f15cf309f4cc7385b7b032e6d08e5c3a'
Invoke-ProjectCommand "$NodeHome\npm.cmd" --prefix frontend ci --no-audit --no-fund
Invoke-ProjectCommand "$NodeHome\npm.cmd" --prefix frontend run build
if ($WithTests -or !(Test-Path "$Cache\browsers\chromium-1248\chrome-win64\chrome.exe")) {
    Invoke-ProjectCommand "$NodeHome\npm.cmd" --prefix qa/browser ci --no-audit --no-fund
    Invoke-ProjectCommand "$NodeHome\node.exe" qa/browser/node_modules/playwright/cli.js install chromium --no-shell
}
Write-Host 'CortexLab is ready. Run START.bat.'
