# Compile a test-only desktop shell against the actual local UI and worker.
param([switch]$Revision,[string]$Models='',[switch]$Service,[switch]$Workspace,[switch]$Updates,[switch]$Community,[switch]$Images,[switch]$ImageGPU,[switch]$ModelManager,[switch]$History,[switch]$Preferences,[switch]$PreferencesGPU)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
if($ImageGPU){$Images=$true}
if($PreferencesGPU){$Preferences=$true}
if($Service -or $Workspace -or $Updates -or $Community -or $Images -or $ModelManager -or $History -or $Preferences){$Revision=$true}
$area=if($Preferences){'preferences'}elseif($History){'history'}elseif($ModelManager){'model-manager'}elseif($Images){'images'}elseif($Community){'community'}elseif($Updates){'updates'}elseif($Workspace){'workstation'}elseif($Service){'astrbot'}elseif($Revision){'rev2'}else{'motion'}
$profile=if($Revision){'qa-'+(Get-Date -Format 'yyyyMMdd-HHmmss')}else{'proof'}
$stage=New-Item -Path "build\$area\$profile" -ItemType Directory -Force
$dir=$stage.Parent.FullName
$bin=(Resolve-Path -LiteralPath 'build\Studio').Path
Copy-Item "$bin\*.dll" -Destination $dir -Force
if ($Revision) {
    if(!$Models){$Models=(Get-Content -LiteralPath "$bin\local-models.path" -Encoding utf8 -Raw).Trim()}
    if(!(Test-Path -LiteralPath $Models -PathType Container)){throw 'Missing test models'}
    $options=@{setup=$true;boot='lazy';autoASR=$false;models=$Models;root="$stage\data"}
    if($Workspace){$options.metrics=$true}
    if($PreferencesGPU){$options.preferenceGPU=$true}
    if($ImageGPU){
        $options.imageQA=$true
        $mock=Start-Process -FilePath "$bin\py\python.exe" -ArgumentList '-B checks\images.py --serve' -WorkingDirectory (Get-Location).Path -WindowStyle Hidden -RedirectStandardOutput "$stage\port.txt" -RedirectStandardError "$stage\mock.log" -PassThru
        for($i=0;$i -lt 100 -and !(Get-Content "$stage\port.txt" -ErrorAction SilentlyContinue);$i++){Start-Sleep -Milliseconds 100}
        $options.visionPort=[int](Get-Content "$stage\port.txt")
        if(!$options.visionPort){throw 'Test vision server unavailable'}
    }
    $options | ConvertTo-Json | Set-Content "$stage\settings.json" -Encoding utf8
    Write-Output $stage.FullName
} elseif (!(Test-Path -LiteralPath "$stage\settings.json")) {
    '{"setup":true,"boot":"manual"}' | Set-Content "$stage\settings.json" -Encoding utf8
}
$hostCode=[IO.File]::ReadAllText((Resolve-Path 'src\Host.cs'))
$hostCode=$hostCode.Replace('class StudioWindow:Form','partial class StudioWindow:Form').Replace('Home=AppDomain.CurrentDomain.BaseDirectory;', 'Home=Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"../Studio"));')
$hostCode=$hostCode.Replace('profile=Path.Combine(Home,"proof")','profile=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"proof")').Replace('if(test)await Proof();','if(test)await MotionCheck();')
if ($Revision) {
    $hostCode=$hostCode.Replace('BaseDirectory,"proof"','BaseDirectory,"'+$profile+'"').Replace('await MotionCheck();','await RevisionCheck();')
    # Only the native file dialog is stubbed. WebView, storage, engine and decoder are real.
    $hostCode=$hostCode.Replace('if(cmd=="@folder"){','if(cmd=="@pick"){result=TestWave();}else if(cmd=="@folder"){')
    if($Workspace){$hostCode=$hostCode.Replace('await RevisionCheck();','await RevisionCheck("workstation.js");')}
    if($Preferences){$hostCode=$hostCode.Replace('await RevisionCheck();','await RevisionCheck("preferences_ui.js");')}
    if($ModelManager){$hostCode=$hostCode.Replace('await RevisionCheck();','await RevisionCheck("models_ui.js");')}
    if($History){
        & "$bin\py\python.exe" -B checks\history_fixture.py "$stage\settings.json"
        if($LASTEXITCODE){throw 'History fixture failed'}
        $hostCode=$hostCode.Replace('await RevisionCheck();','await RevisionCheck("history_ui.js");')
    }
    if($Images){$hostCode=$hostCode.Replace('await RevisionCheck();','await RevisionCheck("image_ui.js");')}
    if($Updates){$hostCode=$hostCode.Replace('await RevisionCheck();','await RevisionCheck("updates_ui.js");')}
    if($Community){
        $hostCode=$hostCode.Replace('await RevisionCheck();','await RevisionCheck("community_ui.js");')
        $hostCode=$hostCode.Replace('-u -B studio.py ','-u -B ../../checks/community_fixture.py ')
    }
    if($Service){
        $hostCode=$hostCode.Replace('await RevisionCheck();','await RevisionCheck("service_ui.js");')
        $listener=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,0)
        $listener.Start()
        $port=$listener.LocalEndpoint.Port
        $listener.Stop()
        @{port=$port} | ConvertTo-Json | Set-Content "$stage\speech-api.json" -Encoding utf8
    }
}
[IO.File]::WriteAllText("$dir\Host.cs",$hostCode,[Text.UTF8Encoding]::new($false))
$compiler="$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
& $compiler /nologo /target:winexe /platform:x64 /codepage:65001 /win32icon:src\studio.ico "/out:$dir\motion.exe" /r:System.Web.Extensions.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll "/r:$dir\Microsoft.Web.WebView2.Core.dll" "/r:$dir\Microsoft.Web.WebView2.WinForms.dll" "$dir\Host.cs" checks\MotionCheck.cs checks\RevisionCheck.cs
if($LASTEXITCODE){throw 'Test host compilation failed'}
$p=Start-Process -FilePath "$dir\motion.exe" -ArgumentList '--self-test' -WorkingDirectory $dir -PassThru -WindowStyle Hidden
if(!$p.WaitForExit($(if($Revision){720000}else{65000}))){throw 'Test timeout'}
Get-Content "$stage\motion.log" -Encoding utf8
if($p.ExitCode){throw 'WebView2 motion check failed'}
if($ImageGPU -and (!$mock.WaitForExit(1000) -or $mock.ExitCode)){throw 'Vision fixture failed'}

