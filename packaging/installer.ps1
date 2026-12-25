param([switch]$LocalLite)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
& .\packaging\build.ps1 -Local:$LocalLite
$meta=Get-Content -Raw -Encoding UTF8 -LiteralPath src\version.json | ConvertFrom-Json
$version=$meta.version
$compiler="$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$opts=@('/nologo','/target:winexe','/platform:x64','/optimize+','/codepage:65001','/win32icon:src\studio.ico','/r:System.Windows.Forms.dll','/r:System.Drawing.dll','/r:System.Web.Extensions.dll','/r:System.IO.Compression.dll','/r:System.IO.Compression.FileSystem.dll','/r:Microsoft.CSharp.dll')
& $compiler @opts /out:build\Studio\Uninstall.exe build\Version.cs packaging\Uninstall.cs
if ($LASTEXITCODE) {throw '卸载程序编译失败'}
py packaging\payload.py
if ($LASTEXITCODE) {throw '打包检查失败'}
$output="dist\QF-Voice-Studio-$version-Lite-x64.exe"
if($LocalLite){
    $label=if($meta.display){$meta.display.Replace(' ','-')}else{"v$version"}
    $folder=New-Item -ItemType Directory -Force -Path "build\releases\$label"
    $output=Join-Path $folder.FullName "QF-Voice-Studio-$label-Lite-x64.exe"
}
& $compiler @opts '/resource:build\client.zip,client' "/out:$output" build\Version.cs packaging\Setup.cs
if ($LASTEXITCODE) {throw '轻量版编译失败'}
if($LocalLite){
    Get-FileHash -LiteralPath $output -Algorithm SHA256
    return
}
& $compiler @opts /define:FULL '/resource:build\client.zip,client' /out:build\FullStub.exe build\Version.cs packaging\Setup.cs
if ($LASTEXITCODE) {throw '完整版编译失败'}
py packaging\payload.py full
if ($LASTEXITCODE) {throw '完整安装包校验失败'}

