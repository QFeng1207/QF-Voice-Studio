"""QF Voice Studio bridge for a local Windows AstrBot / OneBot instance."""
import base64
import hashlib
import json
import os
import random
import re
from pathlib import Path

import httpx
from astrbot.api.event import AstrMessageEvent, filter
from astrbot.api.message_components import Plain, Record
from astrbot.api.provider import LLMResponse, ProviderRequest
from astrbot.api.star import Star

from .qf_link import protect

MODES = {"语音": "voice", "双发": "both", "智能": "smart", "随机": "random", "文字": "off"}
MOODS = {
    "日常": ("自然、轻松", 1.0), "开心": ("兴奋、活泼", 1.1),
    "生气": ("不满、语气加重", 1.05), "安慰": ("温柔、缓慢", .9),
    "害羞": ("轻声、略带停顿", .95), "撒娇": ("俏皮、柔和", .98),
    "傲娇": ("傲娇、略带不满", 1.03),
}
HINT = ("\n请根据最终回复的语气，在普通聊天回复开头加一个语音标记，格式为【QF:开心】。"
        "只从以下词中选一个：" + "、".join(MOODS) + "。其余正文照常。代码、工具调用和结构化输出不要加标记。")
TAG = re.compile(r"^\s*【QF[:：]\s*([^】\r\n]{1,16})】\s*")
COMMANDS = {"语音开启", "语音关闭", "切换音色", "音色列表", "试听", "语速", "情绪", "朗读"}


def pairing():
    if os.name != "nt":
        return None
    try:
        path = Path(os.environ["LOCALAPPDATA"]) / "QF Voice Studio" / "astrbot-link.json"
        link = json.loads(path.read_bytes())
        if (type(link["port"]) is int and 1024 <= link["port"] <= 65535
                and link["reply"] in MODES.values() and isinstance(link["admins"], list)
                and type(link["probability"]) is int and 0 <= link["probability"] <= 100
                and isinstance(link["secret"], str)):
            return link
    except (OSError, KeyError, ValueError, TypeError):
        pass
    return None


def scope(event):
    group = event.get_group_id()
    peer = "g:" + str(group) if group else "p:" + str(event.get_sender_id())
    key = f"{event.get_platform_id()}:{event.get_self_id()}:{peer}"
    return "session_" + hashlib.sha256(key.encode()).hexdigest()


def mode(link, prefs):
    return "off" if link["reply"] == "off" else prefs.get("mode", link["reply"])


def choose(voices, name):
    name = name or voices["default"]
    for item in voices["data"]:
        if item["id"] == name:
            return item
    matches = [v for v in voices["data"] if v["name"] == name]
    return matches[0] if len(matches) == 1 else None


class VoiceError(Exception):
    pass


async def request(link, body=None):
    try:
        key = protect(link["secret"], decrypt=True)
        if not key.startswith("sk-qf-"):
            raise VoiceError("配对失效，请在工作室重新配对。")
        async with httpx.AsyncClient(
            base_url=f"http://127.0.0.1:{link['port']}/v1/",
            headers={"Authorization": "Bearer " + key}, trust_env=False,
            follow_redirects=False, timeout=httpx.Timeout(185, connect=2),
        ) as client:
            if body is None:
                response = await client.get("voices", timeout=3)
            else:
                response = await client.post("audio/speech", json=body)
            if response.status_code != 200:
                raise VoiceError({401: "配对已失效。", 403: "音色或参数未获授权。",
                                  429: "调用频繁，请稍后再试。"}.get(response.status_code, "请检查工作室的模型和引擎。"))
            if body is None:
                return response.json()
            wav = response.content
            if (response.headers.get("content-type") != "audio/wav" or len(wav) <= 44
                    or wav[:4] != b"RIFF" or wav[8:12] != b"WAVE"):
                raise VoiceError("未收到有效的 WAV 音频。")
            return Record.fromBase64(base64.b64encode(wav).decode("ascii"))
    except (httpx.HTTPError, OSError, ValueError):
        raise VoiceError("无法连接本机语音服务，请检查配对并启动 API。") from None


async def synthesize(link, prefs, text, mood="", voices=None):
    voices = voices or await request(link)
    voice = choose(voices, prefs.get("voice"))
    if not voice:
        raise VoiceError("音色不可用，请用 /音色列表 查看可选项。")
    if not 0 < len(text) <= voices["limit"]:
        raise VoiceError(f"请输入 1 至 {voices['limit']} 个字符。")
    body = dict(model="breezetts2", input=text, voice=voice["id"], response_format="wav")
    emotion = prefs.get("emotion", "默认")
    if emotion == "自动":
        emotion = mood
    if emotion in MOODS and voice["adjust"]:
        body["instructions"], factor = MOODS[emotion]
        body["speed"] = round(min(2, max(.5, voice["speed"] * factor)), 3)
    if "speed" in prefs and voice.get("speed_adjust", voice["adjust"]):
        body["speed"] = prefs["speed"]
    return await request(link, body)


class QFVoice(Star):
    @filter.on_llm_request()
    async def add_direction(self, event: AstrMessageEvent, req: ProviderRequest):
        if event.get_platform_name() != "aiocqhttp":
            return
        link = pairing()
        if not link or link["reply"] == "off":
            return
        cfg = self.context.get_config(event.unified_msg_origin)
        if (cfg.get("provider_tts_settings", {}).get("enable")
                or event.get_extra("enable_streaming", cfg.get("provider_settings", {}).get("streaming_response"))):
            return
        prefs = await self.get_kv_data(scope(event), {})
        if prefs.get("emotion") == "自动" and mode(link, prefs) != "off":
            try:
                voice = choose(await request(link), prefs.get("voice"))
            except (VoiceError, KeyError, TypeError, ValueError):
                return
            if not voice or not voice.get("adjust"):
                return
            if HINT not in (req.system_prompt or ""):
                req.system_prompt = (req.system_prompt or "") + HINT
            event.set_extra("qf_direction", True)

    @filter.on_llm_response(priority=100)
    async def read_direction(self, event: AstrMessageEvent, resp: LLMResponse):
        if not event.get_extra("qf_direction") or not resp or resp.role != "assistant":
            return
        parts = resp.result_chain.chain if resp.result_chain else []
        first = next((part for part in parts if isinstance(part, Plain)), None)
        text = first.text if first else resp.completion_text
        match = TAG.match(text or "")
        if match:
            event.set_extra("qf_mood", match[1].strip())
            if first:
                first.text = text[match.end():]
            else:
                resp.completion_text = text[match.end():]

    @filter.on_decorating_result(priority=-100)
    async def voice_reply(self, event: AstrMessageEvent):
        result = event.get_result()
        if (event.get_platform_name() != "aiocqhttp" or not result or not result.is_llm_result()
                or not result.chain or not all(isinstance(p, Plain) for p in result.chain)
                or event.get_extra("qf_handled") or event.is_stopped()):
            return
        link = pairing()
        if not link or link["reply"] == "off":
            return
        if self.context.get_config(event.unified_msg_origin).get("provider_tts_settings", {}).get("enable"):
            return
        text = "".join(p.text for p in result.chain).strip()
        prefs = await self.get_kv_data(scope(event), {})
        reply = mode(link, prefs)
        if (not text or reply == "off" or
                (reply == "random" and random.randrange(100) >= link["probability"]) or
                (reply == "smart" and (len(text) > 120 or re.search(r"~{3}|\x60|https?://|^\s*(?:def |class |# |[{}])", text, re.M)))):
            return
        event.set_extra("qf_handled", True)
        try:
            record = await synthesize(link, prefs, text, event.get_extra("qf_mood", ""))
        except (VoiceError, KeyError, TypeError, ValueError):
            self.logger.warning("QF 语音合成未完成，保留原文字回复。")
            return
        if (pairing() == link and event.get_result() is result and not event.is_stopped()
                and mode(link, await self.get_kv_data(scope(event), {})) == reply):
            result.chain = [*result.chain, record] if reply == "both" else [record]

    @filter.platform_adapter_type(filter.PlatformAdapterType.AIOCQHTTP)
    @filter.command("语音状态", alias=COMMANDS)
    async def commands(self, event: AstrMessageEvent):
        """管理当前 QQ 会话的 QF 音色、语速、情绪和回复方式。"""
        link = pairing()
        if event.get_platform_name() != "aiocqhttp" or not link:
            return
        sender = str(event.get_sender_id())
        if not (sender in link["admins"] if link["admins"] else event.is_admin()):
            yield event.plain_result("只有语音管理员能使用此指令。")
            return
        parts = event.get_message_str().strip().lstrip("/").split(maxsplit=1)
        cmd, value = parts[0], parts[1].strip() if len(parts) > 1 else ""
        if cmd not in COMMANDS and cmd != "语音状态":
            return
        key = scope(event)
        prefs = dict(await self.get_kv_data(key, {}))
        try:
            if cmd == "语音关闭":
                prefs["mode"] = "off"
                message = "当前会话已恢复文字回复。"
            elif cmd == "语音开启":
                if link["reply"] == "off":
                    raise VoiceError("请先在工作室开启自动语音回复。")
                if not value or value == "跟随":
                    prefs.pop("mode", None)
                elif value in MODES:
                    prefs["mode"] = MODES[value]
                else:
                    raise VoiceError("可选跟随、语音、双发、智能、随机或文字。")
                message = "当前会话已更新回复方式。"
            elif cmd == "情绪":
                if value not in (*MOODS, "自动", "默认"):
                    raise VoiceError("可选自动、默认、" + "、".join(MOODS) + "。")
                prefs["emotion"] = value
                message = "已选择" + value + "。仅对允许调节的高级音色生效。"
            elif cmd == "语速":
                if value == "默认":
                    prefs.pop("speed", None)
                else:
                    try:
                        speed = float(value)
                    except ValueError:
                        speed = 0
                    if not .5 <= speed <= 2:
                        raise VoiceError("语速范围为 0.5 到 2，也可填默认。")
                    prefs["speed"] = speed
                message = "语速已更新，锁定参数的音色仍使用工作室设置。"
            else:
                voices = await request(link)
                if cmd == "音色列表":
                    yield event.plain_result("\n".join(f"{v['name']} · {v['id']}" for v in voices["data"]) or "暂无可用音色。")
                    return
                if cmd in ("试听", "切换音色"):
                    voice = choose(voices, value if value != "默认" else "")
                    if not voice:
                        raise VoiceError("请使用已授权的音色别名或唯一的显示名称。")
                    if value and value != "默认":
                        prefs["voice"] = voice["id"]
                    else:
                        prefs.pop("voice", None)
                    message = "当前音色已切换为" + voice["name"] + "。"
                if cmd in ("试听", "朗读"):
                    text = "你好，这是我的声音。" if cmd == "试听" else value
                    record = await synthesize(link, prefs, text, voices=voices)
                    if pairing() == link:
                        yield event.chain_result([record])
                    return
                if cmd == "语音状态":
                    current = next(name for name, m in MODES.items() if m == mode(link, prefs))
                    yield event.plain_result(f"QF 已连接 · {current} · 音色 {prefs.get('voice') or voices['default']} · "
                                             f"语速 {prefs.get('speed', '默认')} · 情绪 {prefs.get('emotion', '默认')}")
                    return
            await self.put_kv_data(key, prefs)
            yield event.plain_result(message)
        except VoiceError as exc:
            yield event.plain_result(str(exc))
