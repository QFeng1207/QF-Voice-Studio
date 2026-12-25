"""Exercise settings, worker ordering and cleanup failures without loading models."""
import logging, tempfile, threading, time
from pathlib import Path
from unittest.mock import patch

from studio import Studio, read, write


def until(fn):
    end = time.monotonic() + 6
    while time.monotonic() < end:
        if fn():
            return
        time.sleep(.01)
    raise AssertionError(f"timeout, worker events: {events}")


with tempfile.TemporaryDirectory(dir="build") as folder, patch.object(Studio, "monitor", lambda s: None):
    profile = Path(folder) / "settings.json"
    write(profile, dict(setup=True, boot="lazy", updates="manual", root=folder))
    s = Studio(profile)
    events = []
    entered = threading.Event()

    def settings(**opts):
        s.call("settings", {"opts": opts})

    def submit(name):
        return s.enqueue(dict(name=name, mode="image"), 1)

    def finish(job, state="done"):
        until(lambda: s.getjob(job)["state"] == state)
        return s.getjob(job)

    def render(doc, abort):
        name = doc["name"]
        events.append(name)
        s.engine.lastmodel = "image"
        if name == "fail":
            raise RuntimeError("test inference failure")
        if name in ("cancel", "pause"):
            entered.set()
            until(abort)
            raise InterruptedError()
        return name + ".png"

    def free():
        events.append("free")
        s.engine.lastmodel = ""

    try:
        s.images.render = render
        s.engine.free = free
        initial = read(profile)
        for bad in [dict(port=True), dict(port=1.1), dict(port=-1), dict(port=65536),
                    dict(naming=[]), dict(naming="a"*161), dict(start="missing"), dict(glass=101),
                    dict(backupCount=0), dict(idleMinutes=1), dict(autosaveSeconds=False),
                    dict(unloadAfterTask="false"), dict(imageEdge=111), dict(defaults={"speed":3})]:
            try:
                settings(**bad)
            except ValueError:
                assert read(profile) == initial
            else:
                raise AssertionError(bad)
        print("PASS invalid preferences rejected without overwriting settings")
        finish(submit("default"))
        assert events == ["default"] and s.idle_since
        s.idle_since = time.monotonic() - 301
        s.wake.set()
        until(lambda: events[-1] == "free" and s.running is None)
        print("PASS default desktop timeout releases only after five idle minutes")
        settings(idleMinutes=0)
        finish(submit("manual"))
        s.idle_since = time.monotonic() - 7200
        s.wake.set()
        until(lambda: not s.wake.is_set() and s.running is None)
        assert events[-1] == "manual"
        settings(unloadAfterTask=True)
        until(lambda: events[-1] == "free" and s.running is None)
        print("PASS manual mode keeps model and switching to automatic releases idle model")
        with s.lock:
            first, second = submit("one"), submit("two")
        finish(second)
        assert events[-4:] == ["one","free","two","free"] and finish(first)["output"] == "one.png"
        print("PASS unload occurs once between queued jobs and after final job")
        finish(submit("fail"), "failed")
        assert events[-2:] == ["fail", "free"]
        for op, state in [("pause","paused"), ("cancel","cancelled")]:
            entered.clear()
            job = submit(op)
            assert entered.wait(4)
            s.action(job, op)
            finish(job, state)
            assert events[-2:] == [op,"free"]
            settings(boot="manual")
            try:
                s.action(job, "resume" if op == "pause" else "retry")
            except ValueError as ex:
                assert "手动启动" in str(ex) and s.getjob(job)["state"] == state
            else:
                raise AssertionError("resume bypassed manual engine startup")
            settings(boot="lazy")
        print("PASS failure, pause and cancellation release the active model")
        print("PASS resuming a task honors manual start and keeps the original task intact")
        with patch.object(s.engine, "free", side_effect=OSError("test cleanup failure")):
            assert finish(submit("safe"))["output"] == "safe.png" and s.release_error
        assert finish(submit("later"))["output"] == "later.png" and not s.release_error
        print("PASS failed unload preserves output, reports error and permits next job")
        settings(backupCount=5, port=65535, start="last", theme="dark", autosaveSeconds=60)
        paths = [s.save(dict(mode="design", rows=[], name=str(i)), auto=True) for i in range(8)]
        assert s.configinfo()["recovery"] == paths[-5:][::-1] and not Path(paths[0]).exists()
        s.close()
        s = Studio(profile)
        assert s.opts["start"] == "last" and s.opts["theme"] == "dark" and s.opts["unloadAfterTask"]
        assert s.opts["idleMinutes"] == 0 and s.opts["autosaveSeconds"] == 60 and s.engine.preferred == 65535
        assert s.configinfo()["recovery"] == paths[-5:][::-1]
        print("PASS custom retention, restart, saved timeout and startup settings")
    finally:
        s.close()
        logging.shutdown()
