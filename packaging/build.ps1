param([switch]$Local)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
$bin=(Resolve-Path 'build\Studio').Path
$meta=Get-Content -Raw -Encoding UTF8 -LiteralPath src\version.json | ConvertFrom-Json
$version=$meta.version
if ($version -notmatch '^\d+\.\d+\.\d+$') {throw '版本号无效'}
'[assembly: System.Reflection.AssemblyVersion("'+$version+'.0")]' | Set-Content -Encoding ASCII build\Version.cs
$compiler="$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if ($meta.display) {
    if ($meta.display -notmatch '^[a-zA-Z0-9. -]+$') {throw '版本名称无效'}
    '[assembly: System.Reflection.AssemblyInformationalVersion("'+$meta.display+'")]' | Add-Content -Encoding ASCII build\Version.cs
}
if (!$Local -or !(Test-Path src\studio.ico)) { & .\packaging\icon.ps1 }
if (!(Test-Path "$bin\py\Lib\site-packages\PIL") -and (Test-Path "$bin\engine\python_embeded\Lib\site-packages\PIL")) {
    Copy-Item "$bin\engine\python_embeded\Lib\site-packages\pil*" -Destination "$bin\py\Lib\site-packages" -Recurse -Force
}
Copy-Item src\*.py,src\*.json,src\studio.ico -Destination $bin -Force
Copy-Item src\ui -Destination $bin -Recurse -Force
Copy-Item src\image_nodes -Destination $bin -Recurse -Force
if (!$Local) {
    py -B packaging\payload.py plugin
    if($LASTEXITCODE){throw "AstrBot 插件打包失败"}
}
& $compiler /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 /win32icon:src\studio.ico "/out:$bin\QF STUDIO.exe" /r:System.dll /r:System.Core.dll /r:System.Web.Extensions.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll "/r:$bin\Microsoft.Web.WebView2.Core.dll" "/r:$bin\Microsoft.Web.WebView2.WinForms.dll" build\Version.cs src\Host.cs
if($LASTEXITCODE){throw "编译失败"}
Get-Item -LiteralPath "$bin\QF STUDIO.exe" | Select-Object FullName,Length,LastWriteTime

