$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path $PSScriptRoot -Parent
Set-Location -LiteralPath $ProjectRoot
$Cache = Join-Path $ProjectRoot '.cache'
$Runtime = Join-Path $ProjectRoot '.runtime'
$NodeHome = Join-Path $Runtime 'node-v24.15.0-win-x64'
$PythonHome = Join-Path $Runtime 'python\cpython-3.12.13-windows-x86_64-none'
$env:CORTEX_PYTHON = Join-Path $PythonHome 'python.exe'
$env:PYTHONPATH = Join-Path $Runtime 'packages'
$env:PYTHONNOUSERSITE = '1'
$env:PYTHONUTF8 = '1'
$env:Path = "$NodeHome;$PythonHome;$env:Path"
$env:TEMP = Join-Path $Cache 'tmp'
$env:TMP = $env:TEMP
$env:PIP_CACHE_DIR = Join-Path $Cache 'pip'
$env:PIP_DISABLE_PIP_VERSION_CHECK = '1'
$env:npm_config_cache = Join-Path $Cache 'npm'
$env:NEXT_TELEMETRY_DISABLED = '1'
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $Cache 'browsers'
$env:MOCK_GPU = 'true'
$env:LIVE_GPU_ENABLED = 'false'
$env:GENAI_ENABLED = 'false'
$env:CORTEX_DEFINE_MODAL_APP = 'false'
$env:NEXT_PUBLIC_API_BASE_URL = ''
New-Item -ItemType Directory -Force $Runtime, $env:TEMP | Out-Null

function Invoke-ProjectCommand {
    param([string]$Program, [Parameter(ValueFromRemainingArguments=$true)][string[]]$Parameters)
    & $Program @Parameters
    if ($LASTEXITCODE -ne 0) { throw "$Program $Parameters failed with exit code $LASTEXITCODE" }
}
