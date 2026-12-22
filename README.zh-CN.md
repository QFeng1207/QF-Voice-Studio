<p align="center"><img src="src/ui/brand.png" width="80" alt="QF Voice Studio 图标"></p>
<h1 align="center">QF Voice Studio</h1>
<p align="center"><a href="README.md">English</a> · <strong>简体中文</strong></p>

QF Voice Studio 是一款基于 Breeze TTS 2 的 Windows 本地配音工作室。粘贴台词或导入 SRT 字幕，为每位说话人选好音色，就能在本机生成配音。试听后，哪句需要调整就单独重做哪句。

**0.2.3** &nbsp; Windows 10/11 x64 · NVIDIA 显卡 · 中文界面 · 支持中英文语音合成

![克隆配音工作区，左侧为参考音色和生成参数，右侧为台词，底部为波形播放器](docs/assets/studio.png)

[试听《海边来信》](docs/assets/letter.wav) · 9.42 秒 · WAV · 使用 INT8 Hybrid 模型合成，台词见上图。

## 主要功能

- **音色社区**　无需登录即可按游戏、角色或情绪查找，支持试听、单条下载和整包入库。已下载音色可离线使用。也可[下载云端试听页](https://sdohtyjtouosncrcriap.supabase.co/storage/v1/object/public/qf-community-reader/QF-Voice-Studio.html?download=QF-Voice-Studio.html)，用浏览器打开后联网试听游戏原声并保存录音和头像。添加本机素材后，可在「本机原声」查看录音和角色头像。此素材库不随安装包分发，也不会自动上传。只有确认有权公开分享并投稿后，所选录音、参考文本、展示名称和游戏分组才会上传至东京的社区服务器。审核通过后，任何人都能下载并用于非商用配音。可在投稿时使用的电脑和 Windows 账户下打开「我的投稿」撤回作品，停止新下载。撤回后可单独删除这次记录，其他投稿、审核记录和已保存的副本都会保留。
- **声音设计与克隆**　用文字描述设计新声音，或用已获授权的录音和对应转录克隆音色。音色库按「分组 → 角色 → 样本」管理，支持按名称、拼音和标签搜索。 在「音色管理」里删除角色，会从本地音色库同时移除该角色的所有样本。原录音、已保存工程、排队任务和云端投稿都会保留。
- **参考音色命名**　点击参考音色卡片上名称旁的铅笔，可以把「参考音色 1」改为「温柔」「开心」等名称，也可以恢复默认。名称用于区分样本，实际语气由「情绪控制」设置。
- **多角色与字幕配音**　支持整段输入和逐句编辑。按说话人统一分配音色，也可以单独修改某句。导入 SRT 时保留时间码，角色分配可保存成预设供下一集使用。
- **试听与导出**　点击波形定位，循环播放或调节试听倍速。支持导出混音、分轨和独立片段，格式可选 WAV、FLAC、MP3。底部播放器可在设置里关闭。
- **队列与恢复**　SQLite 保存队列和已完成片段。意外中断后可手动继续，主动取消的任务不会自动恢复。
- **其他应用接入**　通过本机 HTTP API 开放指定音色，或配对 AstrBot 为 QQ 回复生成语音。

## 自动更新

程序启动时会检查 GitHub Releases。只有私有更新渠道需要「使用本机 GitHub 授权」，音色社区无需 GitHub 账号。程序会下载轻量版安装包，先核对 SHA-256，再让你确认安装。运行库按 128 MiB 分卷保存，原因是 GitHub 对单个发布附件有大小限制。下载中断后会从已校验的分卷继续，全部合并并校验通过后才安装运行库。完整环境版超过单个附件限制，仍保留为本机构建产物。

服务默认关闭。安装更新前，程序会等待任务、下载和本机 API 停止，再打开安装向导。旧安装目录和运行环境会保留为回滚副本。

## 第一次生成语音

仓库包含源码、测试和合成示例。**安装包、推理运行环境及模型权重需另行准备。** 从源码开始请先看[编译与打包](#编译与打包)。

已安装工作室的用户，请先确认本机具备 NVIDIA 驱动、WebView2 运行时及 VC++ x64 运行库。

1. 打开「设置 → 配置向导」。如果使用轻量版，先在「安装或修复运行环境」中选择与当前版本匹配的运行库。
2. 选择已有的 ComfyUI `models` 目录，或指定一个新的空文件夹。首次使用建议勾选 **INT8 Hybrid**，点击「下载或修复」。只想检查已有文件时，选择「完整校验」。
3. 进入「声音设计」，依次点击「填入示例」和「生成语音」。这一步无需准备参考录音。
4. 试听结果，导出音频或存入音色库。需要克隆音色时，请确认参考录音和转录文本一致。

### 模型与磁盘空间

两款主模型可以同时安装，每个任务只用其中一款。共用文件只需下载一次，全部安装约需 **14.1 GB**，按十进制计算。

| 组件 | 大小约为 | 用途 |
| --- | ---: | --- |
| INT8 Hybrid | 4.86 GB | 首次使用推荐的主模型 |
| BF16 | 6.97 GB | 另一款可选主模型 |
| 共用文件 | 0.72 GB | 两款主模型共用的音频分词器和配置 |
| Qwen3-ASR | 1.56 GB | 可选，用于自动转录参考录音 |

[下载清单](src/models.json)记录了 [Breeze TTS 2](https://huggingface.co/drbaph/Breeze-TTS-2-comfyui/tree/main) 和 [Qwen3-ASR](https://huggingface.co/PedroMarinhoDev/Qwen3-ASR-ComfyUI/tree/main) 的文件大小、下载地址及 SHA-256。修复时，程序会先备份所选目录中校验不符的文件，再替换它们。

## 本机 API 与 AstrBot

服务**默认关闭**，只监听 `127.0.0.1`。在「API 服务 → 音色映射」中选择带转录的样本，设置别名 `fish`。进入「应用与配对」，点击「添加应用」，授权使用 `fish`，妥善保存仅显示一次的密钥。回到「服务概览」启动服务。

将应用密钥放入当前 PowerShell 会话的环境变量 `QF_VOICE_API_KEY` 后，下面的示例会通过默认端口生成 `reply.wav`。

~~~powershell
$body = @{
    model = 'breezetts2'
    input = '你好，欢迎使用语音工作室。'
    voice = 'fish'
    response_format = 'wav'
} | ConvertTo-Json
$request = @{
    Uri = 'http://127.0.0.1:9880/v1/audio/speech'
    Method = 'Post'
    Headers = @{ Authorization = "Bearer $env:QF_VOICE_API_KEY" }
    ContentType = 'application/json; charset=utf-8'
    Body = [Text.Encoding]::UTF8.GetBytes($body)
    OutFile = 'reply.wav'
}
Invoke-WebRequest -UseBasicParsing @request
~~~

调用 `GET /v1/voices` 可查看已授权的音色别名。长文本可通过 `POST /api/v1/generate` 提交任务，用 `GET /api/v1/tasks/{id}` 查询进度，状态为 `done` 后通过 `GET /api/v1/tasks/{id}/audio` 下载音频。所有接口都需要携带应用密钥。

接入 QQ 请参阅 [AstrBot 插件说明](integrations/astrbot_plugin_qf_voice/README.md)。工作室负责语音合成，现有的 AstrBot 与 OneBot 负责对话、登录及消息发送。插件测试使用了模拟 OneBot 发送端，真实 QQ 收发仍需验证。

## 编译与打包

在仓库根目录打开 PowerShell。需要 Python 3.13、.NET Framework x64 C# 编译器和 WPF。开发机使用 NVIDIA GeForce RTX 5070 Ti Laptop GPU，显存 12 GB。

### 验证桌面端编译

从 NuGet 获取固定版本的 WebView2 SDK。准备脚本会先校验 SHA-256，再提取所需文件。以下步骤可编译 Windows 桌面程序并打包插件。实际生成语音还需要下一节的运行环境。

~~~powershell
New-Item -ItemType Directory -Force vendor | Out-Null
$package = 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.3650.58/microsoft.web.webview2.1.0.3650.58.nupkg'
Invoke-WebRequest -UseBasicParsing -Uri $package -OutFile vendor\webview.zip
py -B packaging\stage.py webview
.\packaging\build.ps1
~~~

桌面程序生成在 `build\Studio\QF Voice Studio.exe`。单独打包插件可运行 `py -B packaging\payload.py plugin`，输出文件为 `dist\astrbot_plugin_qf_voice.zip`。

### 完整程序和安装包

当前[环境准备脚本](packaging/stage.py)依赖单独保存且经过校验的引擎源码和运行库。请在仓库的同级目录 `breezetts2` 中准备有权使用的下列文件。

~~~text
../breezetts2/
  analysis/resources.csv
  analysis/source.csv
  source/app/ComfyUI_windows/ComfyUI/
  original/runtime.zip
~~~

保留上一步的 SDK，关闭工作室及其引擎后再执行。脚本会准备嵌入式 Python、ComfyUI、自定义节点、工作流模板与音频工具，并重新生成模型和运行库清单。

~~~powershell
py -B packaging\stage.py
.\packaging\installer.ps1
~~~

完整环境版和轻量版安装包将生成在 `dist`，两者均不含模型权重。验证两种安装包可运行 `.\checks\verify.ps1 -Label "Build-01" -Models "X:\ComfyUI\models"`。请替换成实际模型路径，每次使用新的验收目录名。

## 源码导览

| 模块 | 入口 |
| --- | --- |
| Windows 窗口与界面 | [Host.cs](src/Host.cs) · [WebView2 界面](src/ui/) |
| 工程、音色库与队列 | [studio.py](src/studio.py) |
| 推理、音频与下载 | [engine.py](src/engine.py) · [audio.py](src/audio.py) · [assets.py](src/assets.py) |
| 本机 API 与配对 | [speech_api.py](src/speech_api.py) · [qf_link.py](src/qf_link.py) · [AstrBot](integrations/astrbot_plugin_qf_voice/) |
| 打包和验证 | [构建脚本](packaging/) · [测试脚本](checks/) |

## 使用与授权

本预览版仅供学习与技术交流，禁止商用。请只处理有权使用的文字与声音。便携工程 `.qfvz` 可能包含参考录音，分享前请检查内容。对外分发前请核对[原模型许可](https://huggingface.co/BreezeBlue/Breeze-TTS-2/blob/main/LICENSE)、[拼音检索组件许可](src/ui/pinyin-pro-LICENSE.txt)和各运行环境组件的许可条款。
