param([string]$Label="实测 QF",[string]$Models='')
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path $PSScriptRoot)
$w=(Get-Location).Path
$meta=Get-Content -Raw -Encoding UTF8 -LiteralPath src\version.json | ConvertFrom-Json
$version=$meta.version
if(!$Models){$Models="$w\checks\GPU\models"}
if(!(Test-Path -LiteralPath $Models -PathType Container)){throw '请通过 -Models 传入已有的测试模型目录'}
$utf=New-Object System.Text.UTF8Encoding($false)
$items=@()
foreach($v in 'Full','Lite'){
    $target="$w\checks\$Label-$v"
    if(Test-Path -LiteralPath $target){throw '需要新的验收目录'}
    $exe="$w\dist\QF-Voice-Studio-$version-$v-x64.exe"
    $items+=Start-Process -FilePath $exe -WindowStyle Hidden -ArgumentList @('--verify',('"'+$target+'"')) -PassThru -RedirectStandardError "$w\checks\$Label-$v.err"
}
foreach ($index in 1,0) {
    $v=@('Full','Lite')[$index]
    $target="$w\checks\$Label-$v"
    $proc=$items[$index]
    $proc.WaitForExit()
    if ($proc.ExitCode -ne 0 -or !(Test-Path -LiteralPath "$target\QF STUDIO.exe")){throw "解包失败 $v"}
    Write-Output "PASS $v extraction"
    foreach($name in @('QF STUDIO.exe','studio.ico','Uninstall.exe','studio.py','audio.py','community.py','community.json','ui\community.js','ui\community.css','speech_api.py','qf_link.py','astrbot_plugin_qf_voice.zip','ui\index.html','ui\studio.js','ui\preferences.js','ui\preferences.css','ui\models.js','ui\models.css','ui\images.js','ui\images.css','image_editor.py','image_workflow.py','image_workflow.json','vision.py','vision.json','ui\create.js','ui\manage.js','ui\speech.js','ui\studio.css','ui\workspace.css','ui\player.js','ui\brand.png','ui\chooser.js','ui\casting.js','ui\chooser.css','ui\pinyin-pro.js','ui\pinyin-pro-LICENSE.txt')){
        if((Get-FileHash -LiteralPath "$target\$name").Hash -ne (Get-FileHash -LiteralPath "$w\build\Studio\$name").Hash){throw "内容不匹配 $v $name"}
    }
    Write-Output "PASS $v matches local EXE, uninstaller, icon, worker and UI"
    if ((Get-Item -LiteralPath "$target\QF STUDIO.exe").VersionInfo.ProductVersion -ne $meta.display -or (Get-Content -Raw -LiteralPath "$target\version.json" | ConvertFrom-Json).version -ne $version) {throw '程序版本与清单不一致'}
    $arguments='--self-test'
    if($v -eq 'Full'){
        New-Item "$target\proof" -ItemType Directory | Out-Null
        $opt=@{setup=$true;root="$target\proof\测试数据";models=$Models;boot="lazy"}
        [IO.File]::WriteAllText("$target\proof\settings.json",($opt|ConvertTo-Json),$utf)
        $arguments+=' --exercise'
    }
    $p=Start-Process -FilePath "$target\QF STUDIO.exe" -ArgumentList $arguments -WorkingDirectory $target -WindowStyle Hidden -PassThru
    if(!$p.WaitForExit(310000)){throw "测试超时 $v"}
    if($p.ExitCode -or !(Test-Path -LiteralPath "$target\proof\passed.txt")){throw "实际程序未通过自检 $v"}
    if((Get-Content -LiteralPath "$target\proof\pages.txt").Count -ne 12){throw '页面数量错误'}
    Write-Output "PASS $v WebView2 and 12 pages"
    if($v -eq 'Full'){
        Get-Content -LiteralPath "$target\proof\exercise.log" -Tail 2
        Get-Content -LiteralPath "$target\proof\engine-ui.txt" | Select-Object -First 1
        & "$target\py\python.exe" -B -u checks\offline.py $Models
        if($LASTEXITCODE){throw '离线检查失败'}
    }
}
