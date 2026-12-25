<p align="center"><img src="src/ui/brand.png" width="84" alt="QF STUDIO"></p>
<h1 align="center">QF STUDIO</h1>
<p align="center"><strong>English</strong> · <a href="README.zh-CN.md">简体中文</a></p>
<p align="center"><a href="https://github.com/QFeng1207/QF-Voice-Studio/releases/download/v3.0.0/QF-Voice-Studio-3.0.0-Lite-x64.exe"><strong>Download v3.0 for Windows</strong></a> · <a href="https://github.com/QFeng1207/QF-Voice-Studio/releases/tag/v3.0.0">Release notes</a> · <a href="https://github.com/QFeng1207/QF-Voice-Studio/releases/download/v3.0.0/SHA256SUMS.txt">SHA-256</a></p>

Dub a scene and retouch its artwork on your Windows PC. **QF STUDIO** brings six voice tools and a masked image editor into one desktop app. Breeze TTS 2 handles speech and Qwen Image 2.1 edits the area you select. Both run locally through the built-in ComfyUI engine.

**Windows 10/11 x64** · NVIDIA GPU · Chinese interface · Chinese and English speech

![Voice cloning in QF STUDIO with a three-line script, reference voice and waveform player](docs/assets/studio.png)

[Listen to “A Letter from the Coast”](docs/assets/letter.wav) · 9.42 s · WAV · Synthetic Chinese narration of the script above using INT8 Hybrid.

## Install or upgrade

**Coming from QF Voice Studio v0.2.3?** Finish running jobs, stop the local API and exit the app. Run the [Lite installer](https://github.com/QFeng1207/QF-Voice-Studio/releases/download/v3.0.0/QF-Voice-Studio-3.0.0-Lite-x64.exe) in your existing install folder. Launch `QF STUDIO.exe`. Existing profiles and model paths still work. The repository URL, installer prefix and three-part tag `v3.0.0` stay compatible with the old updater.

For a new installation, have the NVIDIA driver, WebView2 Runtime and x64 Visual C++ runtime ready. **Lite is about 137 MB. The inference environment and weights are separate.** Install only the models you plan to use.

1. Under **设置 → 引擎与存储 → 运行环境**, choose **安装或修复运行环境**. The automatic download gets the shared runtime (about 2.95 GB) in 22 resumable parts and verifies it before installation.
2. For speech, open **设置 → 模型管理 → 语音**. Link a ComfyUI `models` directory or check **下载** beside INT8 Hybrid, then click **下载选中项**. The **默认** choice is independent of what you download.
3. To hear a first clip, choose **声音克隆 → 声音设计 → 填入示例 → 生成语音**. This needs no reference sample. For image work, go straight to [Edit an image](#edit-an-image).

Update checks use public GitHub Releases by default on new installations. The app verifies the Lite installer's SHA-256 before asking to install. If an older copy asks for GitHub credentials, disable **使用本机 GitHub 授权** or use the download above. Model downloads and the voice community have separate settings.

## Direct a voice performance

Open **声音克隆** to move between the six tools. Each tab keeps its own work in progress.

| Tab | What you can do |
| --- | --- |
| 克隆配音 · Voice cloning | Match an authorized recording with its transcript. Edit the full script or regenerate one line. |
| 音色管理 · Voice library | Organize groups, characters and samples. Search by name, pinyin or tag and label each take by mood. |
| 音色社区 · Community | Browse by game, character or mood. Preview and import a sample or a pack without signing in. |
| 声音设计 · Voice design | Describe a voice, audition the result and save it to your library. |
| 多角色配音 · Multi-speaker | Assign voices by speaker, override individual lines and save the cast for another episode. |
| SRT 字幕配音 · Subtitle dubbing | Import subtitle cues and retain their timing. |

Loop the waveform and adjust playback speed while checking the performance. Export a mix, tracks or clips as WAV, FLAC or MP3. A sample label only helps identify the take. Deleting a character removes its samples from the local library while keeping the recordings, saved projects, queued jobs and community submissions.

### Voice community and sharing

Downloaded voices work offline. Local recordings and portraits stay separate from the public catalog. You can also [download the standalone player](https://sdohtyjtouosncrcriap.supabase.co/storage/v1/object/public/qf-community-reader/QF-Voice-Studio.html?download=QF-Voice-Studio.html) to browse approved recordings in a browser.

Only submit material you have permission to share. After confirmation, selected audio, transcripts, display names and the game label go to the community server in Tokyo. Anyone can download approved packs for noncommercial voiceovers. Withdraw a pack from **我的投稿** on the original PC and Windows profile to stop new downloads. Removing the withdrawn entry leaves moderation records, saved copies and other submissions intact.

## Edit an image

In **图片生成 → 图像编辑**, mark an area with the brush, rectangle or lasso. In the example below, the left side is the original blue ball and the right side is the generated orange version. The grid and shadow outside the mask stay in place.

![A live before-and-after comparison of a masked color change in the Qwen Image 2.1 editor](docs/assets/image-editor.png)

1. Under **设置 → 模型管理 → 图像 → 关联已有目录**, select an existing ComfyUI `models` folder with the three files below. The built-in engine reads them in place. You can leave the other ComfyUI server closed.
2. Import an image, draw the mask and preview the crop. Choose whether the model can see the original content inside the mask. Add an optional reference, describe the change and generate.
3. Drag the divider to compare results. Lock the prompt to try another seed, or continue from a result as the new base image. Restore an earlier version when needed and export a full-size PNG.

~~~text
models/
  diffusion_models/qwen_image_2.1_bf16.safetensors
  text_encoders/qwen3vl_8b_bf16.safetensors
  vae/qwen_image_2.1_vae_bf16.safetensors
~~~

Image weights are supplied separately. VRAM needs vary with the model and crop size. The editor supports prompt history, favorites and instructions for features to preserve across edits. **智能优化** is optional. If you configure a compatible cloud vision service, review the crop, mask, optional reference and text before confirming what to send. Local editing works without this service.

## Preferences, memory and history

![The five settings tabs and appearance preview in dark mode](docs/assets/settings.png)

- Choose a light, dark or system theme, adjust the accent colors and glass opacity, and toggle motion, the player and resource indicators separately.
- Set creation defaults, output naming and backup retention. For limited VRAM, enable **设置 → 引擎与存储 → 每次生成后自动卸载模型**. It is off by default. With it on, the engine unloads once per complete job, including a multi-line script. The next job reloads the model. Otherwise choose 5, 15 or 30 idle minutes, or release manually.
- **队列详情** shows elapsed time and filters history by audio or image. Removing a record and deleting its file are separate actions. The SQLite queue retains completed segments. Resume interrupted jobs manually. Cancelled jobs stay cancelled.

## Speech model storage

You can install both main models and choose one per job. Shared files are stored once. Installing all speech components takes about **14.1 GB** in decimal units.

| Component | Approx. size | Purpose |
| --- | ---: | --- |
| INT8 Hybrid | 4.86 GB | Recommended first model |
| BF16 | 6.97 GB | Alternative main model |
| Shared files | 0.72 GB | Audio tokenizer and configuration for either model |
| Qwen3-ASR | 1.56 GB | Optional transcription of reference samples |

The [download manifest](src/models.json) pins file sizes and SHA-256 hashes for [Breeze TTS 2](https://huggingface.co/drbaph/Breeze-TTS-2-comfyui/tree/main) and [Qwen3-ASR](https://huggingface.co/PedroMarinhoDev/Qwen3-ASR-ComfyUI/tree/main). Repair backs up and replaces mismatched files in the selected folder.

## Local API and AstrBot

The service is **off by default** and binds only to `127.0.0.1`. In **API 服务 → 音色映射**, map a transcribed sample to `fish`. Under **应用与配对**, add an application, grant it access to `fish` and save its one-time key securely. Start the service from **服务概览**.

With the key available in the current PowerShell session as `QF_VOICE_API_KEY`, this request saves speech to `reply.wav` using the default port.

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

Use `GET /v1/voices` to list authorized aliases. For longer jobs, submit `POST /api/v1/generate`, poll `GET /api/v1/tasks/{id}` and fetch `GET /api/v1/tasks/{id}/audio` when the status is `done`. All routes require the same bearer token.

For QQ, follow the [AstrBot plugin guide in Chinese](integrations/astrbot_plugin_qf_voice/README.md). The studio synthesizes the reply. Your existing AstrBot and OneBot setup handles the conversation, QQ login and delivery. Tests used a simulated OneBot sender. Live QQ delivery remains unverified.

## Build from source

Use PowerShell at the repository root with Python 3.13, the x64 .NET Framework C# compiler and WPF. The development machine used an NVIDIA GeForce RTX 5070 Ti Laptop GPU with 12 GB of VRAM.

### Desktop build check

Download the pinned WebView2 SDK from NuGet. The staging script checks its SHA-256 before extracting the required files. This compiles the Windows host and packages the plugin. Speech generation also needs the runtime described below.

~~~powershell
New-Item -ItemType Directory -Force vendor | Out-Null
$package = 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.3650.58/microsoft.web.webview2.1.0.3650.58.nupkg'
Invoke-WebRequest -UseBasicParsing -Uri $package -OutFile vendor\webview.zip
py -B packaging\stage.py webview
.\packaging\build.ps1
~~~

The desktop executable is `build\Studio\QF STUDIO.exe`. To build just the plugin, run `py -B packaging\payload.py plugin`. It writes `dist\astrbot_plugin_qf_voice.zip`.

### Full application and installers

The current [staging script](packaging/stage.py) depends on a separate, verified source and runtime snapshot. Supply an authorized copy in a sibling directory named `breezetts2` with these inputs.

~~~text
../breezetts2/
  analysis/resources.csv
  analysis/source.csv
  source/app/ComfyUI_windows/ComfyUI/
  original/runtime.zip
~~~

Keep the SDK from the previous step. Close the studio and its engine before staging. The script prepares the embedded Python environment, ComfyUI, custom nodes, templates and audio tools. It also regenerates the model and runtime manifests.

~~~powershell
py -B packaging\stage.py
.\packaging\installer.ps1
~~~

The Full and Lite installers are written to `dist`. Neither includes model weights. To check both installers, run `.\checks\verify.ps1 -Label "Build-01" -Models "X:\ComfyUI\models"` with your actual model path and a fresh label for each run.

## Source map

| Area | Entry points |
| --- | --- |
| Windows host and interface | [Host.cs](src/Host.cs) · [WebView2 UI](src/ui/) |
| Projects, voice library and queue | [studio.py](src/studio.py) |
| Inference, audio and downloads | [engine.py](src/engine.py) · [audio.py](src/audio.py) · [assets.py](src/assets.py) |
| Image editor and vision assistant | [image_editor.py](src/image_editor.py) · [image_workflow.py](src/image_workflow.py) · [vision.py](src/vision.py) |
| Settings and model selection | [preferences.js](src/ui/preferences.js) · [models.js](src/ui/models.js) |
| Local API and pairing | [speech_api.py](src/speech_api.py) · [qf_link.py](src/qf_link.py) · [AstrBot](integrations/astrbot_plugin_qf_voice/) |
| Build and verification | [Packaging](packaging/) · [Checks](checks/) |

## Use and permissions

QF STUDIO is for non-commercial learning and technical exchange. Use only text, recordings and images you have permission to process. Portable `.qfvz` projects may contain reference recordings. Review their contents before sharing. Check the [original model license](https://huggingface.co/BreezeBlue/Breeze-TTS-2/blob/main/LICENSE), the [pinyin-pro license](src/ui/pinyin-pro-LICENSE.txt) and the terms of each runtime component before redistribution.

The image editor includes [Inpaint Crop and Stitch 3.0.17](https://github.com/lquesada/ComfyUI-Inpaint-CropAndStitch) under [GPLv3](src/image_nodes/comfyui-inpaint-cropandstitch/LICENSE). The source and license are included in [src/image_nodes](src/image_nodes/).
