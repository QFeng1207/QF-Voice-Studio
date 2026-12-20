"""Run from the AstrBot venv with its core directory as argv[1]. No account or network transport."""
import asyncio
import base64
import io
import json
import os
import socket
import subprocess
import sys
import tempfile
import wave
import zipfile
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / "build/Studio"
PROOF = ROOT / "checks/service"
NAME = "astrbot_plugin_qf_voice"
PKG = ROOT / "dist" / (NAME + ".zip")
MODELS = (APP / "local-models.path").read_text(encoding="utf-8-sig").strip()
SOURCE = ROOT / "checks/verified/QF-Voice-Studio试听.wav"
WORK = tempfile.TemporaryDirectory(dir=ROOT / "build", ignore_cleanup_errors=True)
sandbox = Path(WORK.name)
os.environ.update(ASTRBOT_ROOT=str(sandbox), LOCALAPPDATA=str(sandbox), ASTRBOT_RELOAD="0", NO_PROXY="127.0.0.1,localhost")
sys.path[:0] = [str(sandbox), str(Path(sys.argv[1]).resolve())]
os.chdir(sandbox)
from astrbot import __version__
from astrbot.api.event import MessageChain, ResultContentType
from astrbot.api.message_components import Plain, Record
from astrbot.api.provider import LLMResponse, ProviderRequest
from astrbot.core import astrbot_config, db_helper
from astrbot.core.platform.astrbot_message import AstrBotMessage, MessageMember
from astrbot.core.platform.message_type import MessageType
from astrbot.core.platform.platform_metadata import PlatformMetadata
from astrbot.core.platform.sources.aiocqhttp.aiocqhttp_message_event import AiocqhttpMessageEvent
from astrbot.core.star.star_manager import PluginManager
from astrbot.core.star.star import star_map
from astrbot.core.star.star_handler import star_handlers_registry
from astrbot.core.star.updater import _PluginUpdater
from astrbot.core.provider.sources.openai_tts_api_source import ProviderOpenAITTSAPI


def ok(condition, label):
    assert condition, label
    print("PASS " + label, flush=True)


def event(text="", group="111", sender="12345", platform="aiocqhttp"):
    msg = AstrBotMessage()
    msg.type = MessageType.GROUP_MESSAGE if group else MessageType.FRIEND_MESSAGE
    msg.self_id, msg.group_id, msg.sender = "123", group, MessageMember(sender, "测试")
    msg.message = [Plain(text)]
    e = AiocqhttpMessageEvent(text, msg, PlatformMetadata(platform, "offline test", "fake"),
                              group or sender, bot=AsyncMock())
    e.is_at_or_wake_command = True
    return e


async def exercise(call):
    await db_helper.initialize()
    package = _PluginUpdater.inspect_plugin_archive(str(PKG))
    ok(package["metadata"]["name"] == NAME, "AstrBot " + __version__ + " validates ZIP")
    with zipfile.ZipFile(PKG) as z:
        assert set(z.namelist()) == {NAME + "/" + f for f in ("main.py", "README.md", "metadata.yaml", "qf_link.py")}
        z.extractall(sandbox / "data/plugins")
    cfg = {"provider_settings": {"streaming_response": False}, "provider_tts_settings": {"enable": False}}
    context = SimpleNamespace(get_config=lambda umo: cfg)
    manager = PluginManager(context, astrbot_config)
    loaded, why = await manager.load(specified_dir_name=NAME)
    assert loaded, why
    module = "data.plugins." + NAME + ".main"
    plugin = star_map[module].star_cls
    handlers = {h.handler_name: h for h in star_handlers_registry.get_handlers_by_module_name(module)}
    ok(plugin and len(handlers) == 4, "plugin loaded by AstrBot PluginManager and all four handlers bound")

    async def command(text, group="111", sender="12345"):
        e = event(text, group, sender)
        h = handlers["commands"]
        assert all(f.filter(e, astrbot_config) for f in h.event_filters), text
        result = [item async for item in h.handler(e)]
        assert len(result) == 1, text
        return result[0]

    async def reply(text, group="111", platform="aiocqhttp", use_mood=False):
        e = event(group=group, platform=platform)
        req = ProviderRequest(prompt="测试", system_prompt="原有设定")
        await plugin.add_direction(e, req)
        if use_mood:
            ok("【QF:" in req.system_prompt and req.system_prompt.startswith("原有设定"), "opt-in same-turn emotion hint")
        resp = LLMResponse("assistant", result_chain=MessageChain([Plain(text)]))
        await plugin.read_direction(e, resp)
        if use_mood:
            ok(e.get_extra("qf_mood") == "开心" and "QF:" not in resp.completion_text, "model tag parsed and removed before delivery")
        e.set_result(e.chain_result(resp.result_chain.chain).set_result_content_type(ResultContentType.LLM_RESULT))
        await plugin.voice_reply(e)
        await plugin.voice_reply(e)
        return e.get_result()

    def control(op, **data):
        return call("speechControl", op=op, data=data)

    ok((await reply("未配对")).get_plain_text() == "未配对", "no takeover before pairing")
    sample = call("add", file=str(SOURCE), role="测试", name="合成音色",
                  text="你好，欢迎使用语音工作室。今天的天气真不错。")
    for alias, name in (("fish", "大肥鱼"), ("private", "未授权")):
        control("voice", alias=alias, name=name, sample=sample["id"], model="", mode="advanced",
                speed=1, seed=12, adjust=True)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    control("options", port=port, auto=False, preload=False, model="int8", default="fish",
            fast=True, idle=15, ttl=15)
    params = dict(name="AstrBot", bot=True, admins="12345", voices=["fish"], limit=140,
                  rpm=15, reply="smart", probability=0)
    paired = control("app", **params)
    params["id"] = next(iter(paired["config"]["apps"]))
    control("start")
    ok("管理员" in (await command("朗读 不允许", sender="555")).get_plain_text(), "non-admin cannot synthesize arbitrary text")
    names = (await command("音色列表")).get_plain_text()
    ok("fish" in names and "private" not in names, "only authorized aliases listed")
    ok("已授权" in (await command("切换音色 private")).get_plain_text(), "ungranted voice blocked")
    await command("切换音色 大肥鱼")
    await command("语速 1.08")
    await command("情绪 自动")
    await command("语音开启 双发")
    await command("语音关闭", group="222")
    ok("1.08" in (await command("语音状态")).get_plain_text() and
       "智能" in (await command("语音状态", group="")).get_plain_text() and
       "文字" in (await command("语音状态", group="222")).get_plain_text(), "per-group and private preferences via AstrBot KV")
    for line in ("看这里 https://example.com", "代码：" + chr(96)*3 + "abc", "文" * 121):
        assert (await reply(line, group="333")).get_plain_text() == line
    ok((await reply("保持文字", group="222")).get_plain_text() == "保持文字" and
       (await reply("平台隔离", platform="webchat")).get_plain_text() == "平台隔离", "smart filtering, disabled group and other platforms")
    cfg["provider_tts_settings"]["enable"] = True
    assert (await reply("不重复")).get_plain_text() == "不重复"
    cfg["provider_tts_settings"]["enable"] = False
    ok(not call("status", service=True)["service"]["recent"], "built-in TTS takes priority and skipped requests never queued")
    phrase = "你终于来啦，今天一起去散步吧！"
    result = await reply("【QF:开心】" + phrase, use_mood=True)
    ok(len(result.chain) == 2 and isinstance(result.chain[1], Record) and result.get_plain_text() == phrase,
       "real INT8 synthesis produces one Record and original clean text")
    transport = AsyncMock()
    await AiocqhttpMessageEvent.send_message(transport, MessageChain([result.chain[1]]), is_group=True, session_id="111")
    transport.send_group_msg.assert_awaited_once()
    segment = transport.send_group_msg.await_args.kwargs["message"][0]
    assert segment["type"] == "record" and segment["data"]["file"].startswith("base64://")
    raw = base64.b64decode(segment["data"]["file"][9:], validate=True)
    with wave.open(io.BytesIO(raw)) as wav:
        duration = wav.getnframes() / wav.getframerate()
        frames = wav.readframes(wav.getnframes())
        ok(duration > .3 and max(memoryview(frames).cast("h")) > 350,
           f"OneBot mock transport receives non-silent WAV, {duration:.2f} s, {wav.getframerate()} Hz")
    (PROOF / "qq-reply.wav").write_bytes(raw)
    control("reset", id=params["id"])
    ok("已连接" in (await command("语音状态")).get_plain_text(), "DPAPI re-key without plugin restart")
    await command("语音开启 随机")
    ok((await reply("概率为零")).get_plain_text() == "概率为零", "random probability zero")
    await command("语音开启 语音")
    ok(isinstance((await reply("见到你很开心。")).chain[0], Record), "voice-only reply")
    ok(isinstance((await command("朗读 你好，今天过得怎么样？")).chain[0], Record), "direct read-aloud")
    ok(isinstance((await command("试听 大肥鱼")).chain[0], Record), "audition by display name")
    direct = control("app", name="OpenAI TTS", voices=["fish"], limit=100, rpm=3)
    provider = ProviderOpenAITTSAPI({"type": "openai_tts_api", "api_key": direct["key"],
        "api_base": f"http://127.0.0.1:{port}/v1", "model": "breezetts2",
        "openai-tts-voice": "fish", "timeout": 190}, {})
    try:
        path = await provider.get_audio("本机语音接口测试成功。")
        with wave.open(str(path)) as f:
            ok(f.getframerate() == 24000 and f.getnframes() > 12000,
               "AstrBot built-in OpenAI TTS provider and OpenAI SDK read actual WAV")
    finally:
        await provider.terminate()
    control("app", **(params | dict(reply="off")))
    ok((await reply("保留文字")).get_plain_text() == "保留文字", "global text-only overrides local mode")
    control("app", **params)
    control("stop")
    req = ProviderRequest(prompt="测试", system_prompt="原有设定")
    await plugin.add_direction(event(), req)
    ok(req.system_prompt == "原有设定", "stopped service leaves model prompt untouched")
    ok((await reply("服务关闭")).get_plain_text() == "服务关闭", "service unavailable falls back to text")
    control("toggle", id=params["id"])
    ok(not (sandbox / "QF Voice Studio/astrbot-link.json").exists() and
       (await reply("停用")).get_plain_text() == "停用", "disabled app removes link and stops conversion")
    status = call("status", service=True)
    ok(len(status["service"]["recent"]) == 5 and not status["jobs"] and
       all(t["state"] == "done" for t in status["service"]["recent"]) and
       phrase not in json.dumps(status["service"], ensure_ascii=False), "five completed jobs, no duplicates or chat text in QF history")
    await db_helper.engine.dispose()


def main():
    settings = sandbox / "QF Voice Studio/settings.json"
    settings.parent.mkdir(exist_ok=True)
    settings.write_text(json.dumps(dict(root=str(sandbox / "qf"), setup=True, boot="lazy", models=MODELS)), encoding="utf-8")
    with subprocess.Popen([APP / "py/python.exe", "-B", "-u", "studio.py", settings], cwd=APP,
                          stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding="utf-8",
                          creationflags=subprocess.CREATE_NO_WINDOW) as child:
        def call(cmd, **args):
            print(json.dumps(dict(id=1, cmd=cmd, args=args)), file=child.stdin, flush=True)
            message = json.loads(child.stdout.readline())
            if "error" in message:
                raise RuntimeError(message["error"])
            return message["data"]
        try:
            asyncio.run(exercise(call))
        finally:
            child.stdin.close()
            child.wait(timeout=40)


if __name__ == "__main__":
    try:
        main()
    finally:
        os.chdir(ROOT)
        WORK.cleanup()
