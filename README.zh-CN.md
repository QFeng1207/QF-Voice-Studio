<p align="center"><img src="src/ui/brand.png" width="84" alt="QF STUDIO"></p>
<h1 align="center">QF STUDIO</h1>
<p align="center"><a href="README.md">English</a> · <strong>简体中文</strong></p>
<p align="center"><a href="https://github.com/QFeng1207/QF-Voice-Studio/releases/download/v3.0.0/QF-Voice-Studio-3.0.0-Lite-x64.exe"><strong>下载 Windows 轻量版 v3.0</strong></a> · <a href="https://github.com/QFeng1207/QF-Voice-Studio/releases/tag/v3.0.0">版本说明</a> · <a href="https://github.com/QFeng1207/QF-Voice-Studio/releases/download/v3.0.0/SHA256SUMS.txt">SHA-256</a></p>

在同一个 Windows 窗口里给一段对白配音，再调整封面的一处细节。**QF STUDIO** 把六项声音工具和图像局部编辑放在一起。Breeze TTS 2 负责语音合成，Qwen Image 2.1 负责修改选区，两者都通过内嵌的 ComfyUI 引擎在本机运行。

**Windows 10/11 x64** · NVIDIA 显卡 · 中文界面 · 支持中英文语音

![QF STUDIO 克隆配音工作区，包含参考音色、三句文稿和底部波形播放器](docs/assets/studio.png)

[试听《海边来信》](docs/assets/letter.wav) · 9.42 秒 · WAV · 使用 INT8 Hybrid 合成的中文旁白，文稿见上图。

## 安装与升级

**从 QF Voice Studio v0.2.3 升级**　等待当前任务完成，停止本机 API 并退出程序。运行[轻量版安装包](https://github.com/QFeng1207/QF-Voice-Studio/releases/download/v3.0.0/QF-Voice-Studio-3.0.0-Lite-x64.exe)，选择原安装目录。升级后启动 `QF STUDIO.exe`，原配置和模型路径可以继续使用。为兼容旧版自动更新，仓库地址和安装包文件名前缀保留原名，发布标签使用 `v3.0.0`。

首次安装请准备好 NVIDIA 驱动、WebView2 运行时和 x64 Visual C++ 运行库。**轻量版约 137 MB，推理环境和模型权重单独提供。** 按需准备语音或图像模型即可。

1. 打开 **设置 → 引擎与存储 → 运行环境**，选择 **安装或修复运行环境**。自动下载会分 22 段获取约 2.95 GB 的共用环境，支持断点续传，合并校验后安装。
2. 需要配音时，打开 **设置 → 模型管理 → 语音**，关联已有的 ComfyUI `models` 目录，或勾选 INT8 Hybrid 旁的 **下载**，点击 **下载选中项**。默认模型单选，下载可多选。
3. 第一次试听可直接打开 **声音克隆 → 声音设计 → 填入示例 → 生成语音**，无需准备录音。只做修图可以直接看[图像局部编辑](#图像局部编辑)。

全新安装默认直接从 GitHub 公开发行页检查更新。程序会校验轻量版安装包的 SHA-256，再询问是否安装。旧版如提示登录 GitHub，可关闭 **使用本机 GitHub 授权**，也可直接使用上方的下载链接。模型下载与音色社区独立运行。

## 声音克隆

左侧打开 **声音克隆**，即可在六个子页面间切换。各页分别保留当前编辑状态。

| 子页面 | 用法 |
| --- | --- |
| 克隆配音 | 用已获授权的录音和对应转录克隆声音，支持整段输入、逐句编辑和单句重做。 |
| 音色管理 | 按分组、角色和样本整理素材，可用名称、拼音或标签检索，给不同情绪的样本命名。 |
| 音色社区 | 按游戏、角色或情绪查找音色，免登录试听、单条下载或整包入库。 |
| 声音设计 | 用文字描述一个声音，试听后存入音色库。 |
| 多角色配音 | 按说话人分配音色，单独修改某一句，保存角色预设供下一集使用。 |
| SRT 字幕配音 | 导入字幕，按原时间码配音。 |

可在波形播放器里循环试听、调整播放速度，按需导出混音、分轨或片段，支持 WAV、FLAC 和 MP3。样本名用于区分不同录音，实际语气由情绪控制设置。删除本地角色会一并移除库内样本，原录音、已保存工程、排队任务和云端投稿保留。

### 音色社区与分享

下载的音色可以离线使用。本机原声和角色头像与公开目录分开管理，也可[下载独立试听页](https://sdohtyjtouosncrcriap.supabase.co/storage/v1/object/public/qf-community-reader/QF-Voice-Studio.html?download=QF-Voice-Studio.html)，用浏览器联网试听审核通过的录音。

请只投稿有权公开分享的素材。确认投稿后，所选录音、参考文本、展示名称和游戏分组会上传至东京的社区服务器。审核通过后，任何人都能下载并用于非商用配音。在投稿时使用的电脑和 Windows 账户下打开 **我的投稿**，撤回作品后可停止新下载。删除撤回记录不会影响其他投稿、审核记录或已经保存的副本。

## 图像局部编辑

打开 **图片生成 → 图像编辑**，用画笔、矩形或套索圈出要改的区域。下图左侧是原始蓝球，右侧是改色后的橙球，遮罩外的网格和投影保持原样。

![在 Qwen Image 2.1 编辑器中拖动滑杆，对比蓝色球体和橙色球体](docs/assets/image-editor.png)

1. 在 **设置 → 模型管理 → 图像 → 关联已有目录** 中选择包含下列三个文件的 ComfyUI `models` 目录。可直接复用绘世等整合包的模型，运行内嵌引擎即可，无需再开一个服务。
2. 导入图片、绘制遮罩，预览裁剪区域。选择 **参考原内容** 或 **遮挡原内容**，按需添加参考图，写下修改要求并生成。
3. 拖动对比滑杆查看前后差异。锁定提示词可只换种子重试，也能把结果用作下一次编辑的底图。需要时可回到旧版本，按原图尺寸导出 PNG。

~~~text
models/
  diffusion_models/qwen_image_2.1_bf16.safetensors
  text_encoders/qwen3vl_8b_bf16.safetensors
  vae/qwen_image_2.1_vae_bf16.safetensors
~~~

图像模型需自行准备，显存占用与模型和局部处理尺寸有关。提示词可收藏、查历史，也可记录连续编辑时要保留的特征。**智能优化** 为可选功能。配置兼容的云端视觉服务后，先预览裁剪区域、遮罩、可选参考图和文字，再确认是否发送。不配置云端服务也能在本地编辑。

## 设置、显存与历史记录

![深色模式下的五个设置板块及工作区预览](docs/assets/settings.png)

- 可选浅色、深色或跟随系统，自定义主题配色和玻璃透明度，分别开关动效、底部播放器和性能状态栏。
- 可设置创作默认值、导出命名和备份保留数量。显存紧张时，开启 **设置 → 引擎与存储 → 每次生成后自动卸载模型**。该选项默认关闭。开启后，每个完整任务结束时释放一次模型，多句配音不会逐句卸载。下次生成需要重新加载。关闭时可选择空闲 5、15、30 分钟后释放或仅手动释放。
- **队列详情** 实时显示已用时间，历史可按音频和图片筛选。移除记录与删除文件分开操作。SQLite 队列保留已完成的片段，中断后可手动继续，已取消的任务保持取消。

## 语音模型与磁盘空间

两款主模型可以同时安装，每个任务只用其中一款。共用文件只需下载一次，全部语音组件安装约需 **14.1 GB**，按十进制计算。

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

桌面程序生成在 `build\Studio\QF STUDIO.exe`。单独打包插件可运行 `py -B packaging\payload.py plugin`，输出文件为 `dist\astrbot_plugin_qf_voice.zip`。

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
| 图像编辑与视觉助手 | [image_editor.py](src/image_editor.py) · [image_workflow.py](src/image_workflow.py) · [vision.py](src/vision.py) |
| 设置与模型管理 | [preferences.js](src/ui/preferences.js) · [models.js](src/ui/models.js) |
| 本机 API 与配对 | [speech_api.py](src/speech_api.py) · [qf_link.py](src/qf_link.py) · [AstrBot](integrations/astrbot_plugin_qf_voice/) |
| 打包和验证 | [构建脚本](packaging/) · [测试脚本](checks/) |

## 使用与授权

QF STUDIO 仅供学习与技术交流，禁止商用。请只处理有权使用的文字、录音和图片。便携工程 `.qfvz` 可能包含参考录音，分享前请检查内容。对外分发前请核对[原模型许可](https://huggingface.co/BreezeBlue/Breeze-TTS-2/blob/main/LICENSE)、[拼音检索组件许可](src/ui/pinyin-pro-LICENSE.txt)和各运行环境组件的许可条款。

图像编辑器包含 [Inpaint Crop and Stitch 3.0.17](https://github.com/lquesada/ComfyUI-Inpaint-CropAndStitch)，该组件采用 [GPLv3](src/image_nodes/comfyui-inpaint-cropandstitch/LICENSE) 许可。[组件目录](src/image_nodes/)内附源码和许可文本。
