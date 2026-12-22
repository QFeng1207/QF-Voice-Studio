<p align="center"><img src="src/ui/brand.png" width="80" alt="QF Voice Studio logo"></p>
<h1 align="center">QF Voice Studio</h1>
<p align="center"><strong>English</strong> · <a href="README.zh-CN.md">简体中文</a></p>

Turn a script or an SRT file into a voice track on your Windows PC. QF Voice Studio runs Breeze TTS 2 locally. Assign a voice to each speaker, listen to the scene, then regenerate just the lines you want to change.

**0.2.3** &nbsp; Windows 10/11 x64 · NVIDIA GPU · Chinese interface · Chinese and English speech

![Voice cloning workspace with a reference sample, a three-line script and the waveform player](docs/assets/studio.png)

[Listen to “A Letter from the Coast”](docs/assets/letter.wav) · 9.42 s · WAV · Synthetic Chinese narration generated from the script above using INT8 Hybrid.

## What you can do

- **Voice community (音色社区).** Browse by game, search by character or mood, listen and import individual samples or a whole pack without an account. Downloaded voices work offline. If you add a local collection, **Local recordings (本机原声)** shows its clips and character portraits separately. The app never bundles or automatically shares your local files. You can also [download the community player](https://sdohtyjtouosncrcriap.supabase.co/storage/v1/object/public/qf-community-reader/QF-Voice-Studio.html?download=QF-Voice-Studio.html) and open it in a browser to stream approved game recordings and save audio and portraits. When you confirm permission to share an original recording, the selected audio, transcripts, display names and game label go to the community server in Tokyo. Approved packs are available to everyone for noncommercial voiceovers. In **My submissions** on the original PC and Windows profile, withdraw a pack to stop new downloads. You can remove that entry from your history without affecting other submissions, moderation records or saved copies.
- **Design or clone a voice.** Start with a description, or pair an authorized recording with its transcript. Organize samples by group and character, then search by name, pinyin or tag. Deleting a character in Voice Management removes it and all its samples from the local library. Recordings, saved projects, queued jobs and community posts are preserved.
- **Name reference samples.** Click the pencil beside a sample name to label a take by mood or delivery. You can restore the original name at any time. Changing a label leaves the synthesis instructions unchanged.
- **Direct a scene.** Paste a script, assign voices by speaker, and override individual lines. Import SRT cues to keep their timing. Save a cast preset for the next episode.
- **Review and export.** Seek or loop the waveform, adjust playback speed, and export a mix, separate tracks or clips in WAV, FLAC or MP3. The bottom player is optional.
- **Pick up where you left off.** The SQLite queue saves completed segments. Resume interrupted work manually. Cancelled jobs stay cancelled.
- **Connect another app.** Expose selected voices through a local HTTP API or pair the studio with AstrBot for QQ.

## Updates

The app checks GitHub Releases at startup. **Use local GitHub authorization** applies to private update channels only. The voice community works independently of GitHub. The app can download the Lite installer and verify its SHA-256 before asking you to install it. The runtime is split into 128 MiB parts because GitHub limits each release asset to under 2 GiB. Parts resume after an interrupted download and are joined and verified before the runtime is installed. The Full installer is kept as a local build artifact because it is larger than GitHub's per-asset limit.

The service is off by default. Update installation waits for active jobs, downloads and the local API to stop, then opens the installer. The old installation and runtime are kept as a rollback copy.

## Generate your first clip

This repository contains source code, tests and synthetic examples. **The installers, inference runtime and model weights are separate.** For a new checkout, see [Build from source](#build-from-source).

With a working installation, an NVIDIA driver, the WebView2 Runtime and the x64 Visual C++ runtime installed, follow these steps. The labels in parentheses match the current interface.

1. Open **Settings → Setup wizard** (设置 → 配置向导). If you have the Lite build, install the matching runtime first under **安装或修复运行环境**.
2. Select an existing ComfyUI `models` directory or choose an empty folder. Select **INT8 Hybrid** for a first run and click **Download or repair** (下载或修复). To inspect an existing folder without changing it, use **完整校验**.
3. Open **Voice design** (声音设计), click **Fill example** (填入示例), then **Generate speech** (生成语音). This works without a reference recording.
4. Preview the result and export it or save it to the voice library. For cloning, check that the transcript matches the reference audio.

### Model storage

You can install both main models and choose one per job. Shared files are stored once. Installing everything takes about **14.1 GB** in decimal units.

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

The desktop executable is `build\Studio\QF Voice Studio.exe`. To build just the plugin, run `py -B packaging\payload.py plugin`. It writes `dist\astrbot_plugin_qf_voice.zip`.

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
| Local API and pairing | [speech_api.py](src/speech_api.py) · [qf_link.py](src/qf_link.py) · [AstrBot](integrations/astrbot_plugin_qf_voice/) |
| Build and verification | [Packaging](packaging/) · [Checks](checks/) |

## Use and permissions

This preview is for non-commercial learning and technical exchange. Only use text and voices you have permission to process. Portable `.qfvz` projects may contain reference recordings. Review their contents before sharing. Check the [original model license](https://huggingface.co/BreezeBlue/Breeze-TTS-2/blob/main/LICENSE), the [pinyin-pro license](src/ui/pinyin-pro-LICENSE.txt) and the terms of each runtime component before redistribution.
