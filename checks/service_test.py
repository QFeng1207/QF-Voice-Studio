"""Exercise the loopback speech API with an isolated library and database."""
import json, logging, socket, tempfile, threading, time, urllib.error, urllib.request
from pathlib import Path
import studio, audio
from qf_link import protect

ROOT = Path.cwd()
MODELS = (ROOT / "build/Studio/local-models.path").read_text(encoding="utf-8-sig").strip()
SOURCE = ROOT / "checks/verified/QF-Voice-Studio试听.wav"


def check(value, label):
    assert value, label
    print("PASS", label)


def wait_for(fn, seconds=15):
    end = time.time() + seconds
    while time.time() < end:
        if fn():
            return
        time.sleep(.1)
    raise AssertionError("timeout")


with tempfile.TemporaryDirectory(dir=ROOT / "build") as work:
    root = Path(work)
    studio.write(root / "settings.json", {
        "root": str(root), "setup": True, "models": MODELS, "boot": "lazy",
    })
    s = studio.Studio(root / "settings.json")
    gate = threading.Event()
    try:
        first = s.add(SOURCE, "轻声", "你好，欢迎使用语音工作室。", "主角", "测试")
        second = s.add(SOURCE, "暖声", "你好，欢迎使用语音工作室。", "旁白", "测试")
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        service = s.speech
        update = lambda op, **data: service.update(op, data)
        check(not service.server, "service disabled by default")
        update("voice", alias="fish", name="大肥鱼", mode="advanced", model="",
               sample=first["id"], speed=1, seed=20, adjust=True)
        update("voice", alias="reader", name="旁白", mode="advanced", model="",
               sample=second["id"], speed=1, seed=20, adjust=True)
        update("options", port=port, model="int8", default="fish", auto=False,
               preload=False, fast=True, idle=15, ttl=15)
        key = update("app", name="QQ", voices=["fish"], rpm=12, limit=120)["key"]
        app_id = next(iter(service.cfg["apps"]))
        other_key = update("app", name="工具", voices=["reader"], rpm=1, limit=55)["key"]
        update("app", id=app_id, name="AstrBot", voices=["fish"], rpm=12,
               limit=120, bot=True)
        link = studio.read(root / "astrbot-link.json")
        paired = protect(link["secret"], decrypt=True)
        check(paired.startswith("sk-qf-") and paired not in service.path.read_text(encoding="utf8")
              and "paired" not in json.dumps(service.settings()),
              "paired key is encrypted and hidden")
        update("start")
        check(service.server.server_address == ("127.0.0.1", port), "IPv4 loopback only")
        base = f"http://127.0.0.1:{port}"
        client = urllib.request.build_opener(urllib.request.ProxyHandler({}))

        def call(route, body=None, expected=200, token=paired, extra=None):
            headers = {"Authorization": "Bearer " + token}
            if body is not None:
                headers["Content-Type"] = "application/json"
            headers.update(extra or {})
            req = urllib.request.Request(
                base + route,
                data=None if body is None else json.dumps(body).encode(),
                headers=headers,
            )
            try:
                response = client.open(req, timeout=210)
            except urllib.error.HTTPError as exc:
                response = exc
            with response:
                raw = response.read()
                assert response.status == expected, (route, response.status, raw[:180])
                if response.headers.get("Content-Type", "").startswith("audio/"):
                    return raw
                return json.loads(raw)

        call("/v1/voices", token="bad", expected=401)
        call("/v1/voices", extra={"Origin": "https://example.com"}, expected=403)
        call("/v1/voices", extra={"Host": "example.com"}, expected=403)
        check("breezetts2" in [x["id"] for x in call("/v1/models")["data"]],
              "model list and request authentication")
        voices = call("/v1/voices")
        check(len(voices["data"]) == 1 and voices["default"] == "fish"
              and "file" not in str(voices), "application-scoped voice list")
        test = {"input": "今天一起去散步吧。", "voice": "fish", "model": "breezetts2",
                "response_format": "wav", "instructions": "温柔，开心"}
        for bad, expected in [
            ({"voice": "reader"}, 403), ({"speed": 999}, 400),
            ({"input": "天" * 121}, 400), ({"model": "unknown"}, 400),
            ({"input": []}, 400),
        ]:
            call("/v1/audio/speech", test | bad, expected)
        seen, releases = [], []

        def render(doc, row, ref, prev, abort):
            s.engine.lastmodel = doc["model"]
            seen.append((doc["instruction"], ref["id"]))
            gate.wait(6)
            if abort():
                raise InterruptedError()
            return SOURCE

        def free():
            releases.append(s.engine.lastmodel)
            s.engine.lastmodel = ""

        s.engine.render = render
        s.engine.free = free
        s.call("settings", {"opts": {"unloadAfterTask": True}})
        idem = {"Idempotency-Key": "example-1"}
        first_task = call("/api/v1/generate", test, 202, extra=idem)
        task_route = "/api/v1/tasks/" + first_task["id"]
        check(call("/api/v1/generate", test, 202, extra=idem)["id"] == first_task["id"],
              "idempotency reuses request")
        call("/api/v1/generate", test | {"input": "不同内容"}, 409, extra=idem)
        call(task_route, token=other_key, expected=404)
        other = call("/api/v1/generate", test | {"voice": "reader"}, 202, token=other_key)
        call("/api/v1/generate", test | {"voice": "reader", "input": "限制第二次"}, 429, token=other_key)
        cancelled = call("/api/v1/tasks/" + other["id"] + "/cancel", {}, token=other_key)
        check(cancelled["state"] == "cancelled", "ownership, rate limit and queued cancellation")
        gate.set()
        wait_for(lambda: call(task_route)["state"] in ("done", "failed"), 25)
        check(call(task_route)["state"] == "done", "asynchronous generation")
        check(releases == ["int8"] and not s.engine.lastmodel, "API unloads once before returning completed audio")
        s.call("settings", {"opts": {"unloadAfterTask": False}})
        wav = call(task_route + "/audio")
        check(call("/v1/audio/speech", test, extra=idem) == wav,
              "OpenAI-compatible audio response")
        output = root / "response.wav"
        output.write_bytes(wav)
        info = audio.inspect(output)
        check(info["duration"] > .3 and max(info["peaks"]) > .01, "non-silent WAV")
        check(seen[0] == ("温柔，开心", first["id"]), "voice and emotion reach renderer")
        preview = update("preview", input="界面测试预览。", voice="fish", response_format="wav")
        check(Path(preview).is_file() and audio.inspect(preview)["duration"] > .3,
              "desktop API preview returns playable audio path")
        check(releases == ["int8"] and s.engine.lastmodel == "int8", "API keeps model with unloading disabled")
        check(not s.status()["jobs"] and "今天一起" not in json.dumps(service.status(True), ensure_ascii=False)
              and "今天一起".encode("utf8") not in (root / "database/studio.db").read_bytes(),
              "chat text stays out of desktop history and database")
        for fmt, header in (("flac", b"fLaC"), ("mp3", b"ID3")):
            data = call("/v1/audio/speech", test | {"response_format": fmt})
            target = root / ("reply." + fmt)
            target.write_bytes(data)
            check(data.startswith(header) and audio.inspect(target)["duration"] > .3, fmt + " response decodes")
        update("voice", id="fish", alias="fish", name="大肥鱼", mode="advanced", model="int8",
               sample=first["id"], backup=second["id"], speed=1, seed=20, emotion="自然", adjust=False)
        call("/v1/audio/speech", test, expected=403)
        call("/v1/audio/speech", {"input": "锁定语速", "speed": 1.1}, expected=403)
        Path(first["file"]).unlink()
        call("/v1/audio/speech", {"input": "使用备用样本", "voice": "fish", "response_format": "wav"})
        check(seen[-1] == ("自然", second["id"]), "locked defaults, stable alias and backup sample")
        update("reset", id=app_id)
        call("/v1/voices", expected=401)
        replacement = protect(studio.read(service.link)["secret"], decrypt=True)
        call(task_route, token=replacement, expected=404)
        check(replacement != paired, "rotated credentials revoke previous audio access")
        update("toggle", id=app_id)
        call("/v1/voices", token=replacement, expected=401)
        check(not service.link.exists(), "disabled pairing removes link and blocks token")
        update("clear")
        check(not service.status(True)["recent"] and not list(service.cache.iterdir()),
              "clear usage and cache")
        update("stop")
        check(not service.server and not service.cfg["auto"], "service stops cleanly")
    finally:
        gate.set()
        s.close()
        logging.shutdown()
