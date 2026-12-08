"""Tests for script/webui.py (fake Session; server on port 0 in a thread)."""
from __future__ import annotations

import json
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

import pytest

import agent
import flowview
import webui

HEADERS = ["Src IP", "Src Port", "Dst IP", "Dst Port", "Timestamp", "Result", "Models"]
IDS = ["iface", "timespan", "model", "replay", "start", "stop", "status", "flows"]


class FakeSession:
    """Records constructor args; poll returns one flow."""

    instances: list["FakeSession"] = []

    gate: threading.Event | None = None  # when set, start() blocks until the test releases it
    entered = threading.Event()
    fail_poll: str | None = None  # when set, poll() raises RuntimeError with this text

    def __init__(self, iface: str, model: str = "ALL", never_block=()) -> None:
        self.args = (iface, model)
        self.never_block = never_block
        self.replayed: list = []
        self.stopped = False
        FakeSession.instances.append(self)

    def start(self) -> None:
        """Optionally block until the test opens the gate."""
        if FakeSession.gate is not None:
            FakeSession.entered.set()
            FakeSession.gate.wait(5)

    def replay(self, flows):
        """Record the flows; return fake ground truth."""
        self.replayed += flows
        return [{"src_ip": "10.99.0.1", "sport": 1, "label": f["label"], "retvals": [2]}
                for f in flows]

    def poll(self):
        """Return one malicious flow and stats (or raise when fail_poll is set)."""
        if FakeSession.fail_poll:
            raise RuntimeError(FakeSession.fail_poll)
        row = flowview.FlowRow("10.0.0.2", 1234, "10.0.0.3", 80, "TCP", "t", "Malicious",
                               "DT: Malicious", 9)
        return [row], {"ST_PKTS": 5}

    def stop(self) -> None:
        """Mark stopped."""
        self.stopped = True


@pytest.fixture(name="srv")
def srv_fixture(monkeypatch, tmp_path: Path):
    """Server on a free port with a fake /sys/class/net and Session."""
    for name in ("ext0", "mgmt0", "lo"):
        (tmp_path / name).mkdir()
    monkeypatch.setattr(agent, "SYS_NET", tmp_path)
    monkeypatch.setattr(agent, "Session", FakeSession)
    monkeypatch.setattr(webui.replay, "pick", lambda n: [{"label": "DDoS", "payloads": [1]}] * n)
    FakeSession.instances = []
    FakeSession.gate, FakeSession.fail_poll = None, None
    FakeSession.entered = threading.Event()
    server = webui.UiServer(("127.0.0.1", 0), "XGB")
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield server
    server.capture.stop()
    server.shutdown()
    server.server_close()


def call(srv, path: str, body=None, raw: bytes | None = None, headers: dict | None = None):
    """Do a request (JSON content type for POST unless overridden); return (status, body)."""
    data = raw if raw is not None else (None if body is None else json.dumps(body).encode())
    hdrs = {"Content-Type": "application/json"} if data is not None else {}
    req = urllib.request.Request(f"http://127.0.0.1:{srv.server_address[1]}{path}", data=data,
                                 headers={**hdrs, **(headers or {})})
    try:
        with urllib.request.urlopen(req, timeout=5) as res:
            text = res.read().decode()
            is_json = res.headers["Content-Type"] == "application/json"
            return res.status, (json.loads(text) if is_json else text)
    except urllib.error.HTTPError as err:
        return err.code, json.loads(err.read() or b"{}")


def test_index_has_controls_and_columns(srv):
    """Page carries the element ids and the header order."""
    status, html = call(srv, "/")
    assert status == 200
    assert all(f'id="{i}"' in html for i in IDS)
    positions = [html.index(f">{h}</th>") for h in HEADERS]
    assert positions == sorted(positions)
    assert "Available Local Interfaces" in html and "Start Packet Capture" in html


def test_interfaces_excludes_mgmt(srv):
    """mgmt0 is never offered."""
    _, data = call(srv, "/api/interfaces")
    assert data["interfaces"] == ["ext0", "lo"] and data["default"] == "ext0"


@pytest.mark.parametrize("body", [
    {"iface": "../x", "timespan": 5, "model": "DT"},
    {"iface": "eth0;rm", "timespan": 5, "model": "DT"},
    {"iface": "mgmt0", "timespan": 5, "model": "DT"},
    {"iface": "ext0", "timespan": 0, "model": "DT"},
    {"iface": "ext0", "timespan": 3601, "model": "DT"},
    {"iface": "ext0", "timespan": "abc", "model": "DT"},
    {"iface": "ext0", "timespan": 5, "model": "RF"},
    {"iface": "ext0", "timespan": 5, "replay": -1}, {"iface": "ext0", "timespan": 5, "replay": 101},
    {"iface": "ext0", "timespan": 5, "replay": "x"},
    {"iface": "ext0", "timespan": 5, "replay": True},
    {"timespan": 5}, {"iface": "ext0"}, {}])
def test_start_rejects_bad_input(srv, body):
    """Bad input gives 400 and never creates a session."""
    assert call(srv, "/api/start", body)[0] == 400
    assert not FakeSession.instances


def test_start_rejects_garbage_and_oversize(srv):
    """Non-JSON is 400; a body over 4 KB is 413."""
    assert call(srv, "/api/start", raw=b"not json")[0] == 400
    assert call(srv, "/api/start", raw=b"x" * 5000)[0] == 413
    assert not FakeSession.instances


def test_start_accepts_and_passes_args(srv):
    """A valid start is 202 and the session gets the exact values."""
    assert call(srv, "/api/start", {"iface": "ext0", "timespan": 30, "model": "dt"})[0] == 202
    assert FakeSession.instances[0].args == ("ext0", "DT")


def test_replay_default_20_injected_over_time(srv, monkeypatch):
    """Default 20 flows are injected as they come due; /api/flows replay grows to 20."""
    monkeypatch.setattr(webui.replay, "SPREAD", 0.01)
    monkeypatch.setattr(webui, "POLL_INTERVAL_S", 0.02)
    call(srv, "/api/start", {"iface": "ext0", "timespan": 5, "model": "ALL"})
    deadline = time.monotonic() + 4
    while len(call(srv, "/api/flows")[1]["replay"]) < 20 and time.monotonic() < deadline:
        time.sleep(0.05)
    assert len(FakeSession.instances[0].replayed) == 20
    assert len(call(srv, "/api/flows")[1]["replay"]) == 20


def test_replay_zero_replays_nothing(srv):
    """replay 0 skips the replay."""
    call(srv, "/api/start", {"iface": "ext0", "timespan": 30, "model": "ALL", "replay": 0})
    assert FakeSession.instances[0].replayed == []


def test_replay_failure_stops_session(srv, monkeypatch):
    """A missing pool file stops the session and is reported (not 202)."""
    def boom(_n):
        raise FileNotFoundError("replay_flows.json")
    monkeypatch.setattr(webui.replay, "pick", boom)
    assert call(srv, "/api/start", {"iface": "ext0", "timespan": 30})[0] == 500
    assert FakeSession.instances[0].stopped


def test_second_start_conflicts(srv):
    """Only one capture at a time."""
    body = {"iface": "ext0", "timespan": 30, "model": "ALL"}
    assert call(srv, "/api/start", body)[0] == 202
    assert call(srv, "/api/start", body)[0] == 409


def test_flows_shape(srv):
    """Snapshot has the contract keys and the polled row."""
    assert call(srv, "/api/flows")[1]["running"] is False
    call(srv, "/api/start", {"iface": "ext0", "timespan": 30, "model": "ALL"})
    for _ in range(50):
        data = call(srv, "/api/flows")[1]
        if data["rows"]:
            break
        time.sleep(0.05)
    assert set(data) == {"running", "remaining_s", "iface", "model", "stats", "rows", "replay",
                         "error"}
    assert data["error"] is None
    assert data["running"] and data["rows"][0]["src_ip"] == "10.0.0.2"
    assert data["stats"] == {"ST_PKTS": 5}


def test_stop(srv):
    """Stop ends the capture and stops the session."""
    call(srv, "/api/start", {"iface": "ext0", "timespan": 30, "model": "ALL"})
    assert call(srv, "/api/stop", {})[0] == 200
    assert call(srv, "/api/flows")[1]["running"] is False
    assert FakeSession.instances[0].stopped


def test_foreign_host_refused(srv):
    """GET and POST with a Host header other than the bound host:port get 403."""
    evil = {"Host": "evil.example:80"}
    assert call(srv, "/api/interfaces", headers=evil)[0] == 403
    assert call(srv, "/", headers=evil)[0] == 403
    assert call(srv, "/api/stop", {}, headers=evil)[0] == 403
    assert not FakeSession.instances


def test_bound_host_accepted(srv):
    """The exact bound host:port is accepted."""
    port = srv.server_address[1]
    assert call(srv, "/api/interfaces", headers={"Host": f"127.0.0.1:{port}"})[0] == 200


@pytest.mark.parametrize("ctype", ["text/plain", "application/x-www-form-urlencoded",
                                   "application/jsonx"])
def test_post_rejects_other_content_type(srv, ctype):
    """A POST that is not application/json is 415 and starts nothing."""
    body = {"iface": "ext0", "timespan": 5, "model": "DT"}
    assert call(srv, "/api/start", body, headers={"Content-Type": ctype})[0] == 415
    assert not FakeSession.instances


def test_post_accepts_json_with_charset(srv):
    """Parameters such as charset are ignored when checking the content type."""
    body = {"iface": "ext0", "timespan": 5, "model": "DT"}
    hdrs = {"Content-Type": "application/json; charset=utf-8"}
    assert call(srv, "/api/start", body, headers=hdrs)[0] == 202


def test_foreign_origin_refused(srv):
    """A present Origin that is not the bound origin is 403."""
    body = {"iface": "ext0", "timespan": 5, "model": "DT"}
    assert call(srv, "/api/start", body, headers={"Origin": "http://evil.example"})[0] == 403
    assert call(srv, "/api/stop", {}, headers={"Origin": "null"})[0] == 403
    assert not FakeSession.instances


def test_same_origin_accepted(srv):
    """The page's own origin is accepted."""
    body = {"iface": "ext0", "timespan": 5, "model": "DT"}
    origin = f"http://127.0.0.1:{srv.server_address[1]}"
    assert call(srv, "/api/start", body, headers={"Origin": origin})[0] == 202


def test_handler_has_socket_timeout():
    """Slow clients are cut off."""
    assert webui.Handler.timeout == webui.HANDLER_TIMEOUT_S


def test_stop_during_concurrent_start(srv):
    """stop() waits for a start in progress, then stops that capture (no hang, no leftover)."""
    cap = srv.capture
    FakeSession.gate = threading.Event()
    starter = threading.Thread(target=cap.start, args=("ext0", 30, "ALL"))
    starter.start()
    assert FakeSession.entered.wait(5)
    stopper = threading.Thread(target=cap.stop)
    stopper.start()
    time.sleep(0.1)
    FakeSession.gate.set()
    starter.join(5)
    stopper.join(5)
    assert not starter.is_alive() and not stopper.is_alive()
    assert not cap.running()
    assert FakeSession.instances[0].stopped


def test_stop_join_is_bounded(monkeypatch):
    """stop() gives up after STOP_JOIN_TIMEOUT_S instead of blocking on a stuck thread."""
    release = threading.Event()
    stuck = threading.Thread(target=release.wait, daemon=True)
    stuck.start()
    cap = webui.Capture("ALL")
    cap._thread = stuck  # pylint: disable=protected-access  # simulate a stuck capture thread
    monkeypatch.setattr(webui, "STOP_JOIN_TIMEOUT_S", 0.05)
    started = time.monotonic()
    cap.stop()
    release.set()
    assert time.monotonic() - started < 2


def test_capture_error_in_snapshot(srv, monkeypatch):
    """A failing poll ends the capture and its message is returned as "error"."""
    monkeypatch.setattr(webui, "POLL_INTERVAL_S", 0.02)
    FakeSession.fail_poll = "bpf map vanished"
    call(srv, "/api/start", {"iface": "ext0", "timespan": 30, "model": "ALL"})
    deadline = time.monotonic() + 4
    data = call(srv, "/api/flows")[1]
    while data["running"] and time.monotonic() < deadline:
        time.sleep(0.05)
        data = call(srv, "/api/flows")[1]
    assert data["running"] is False and data["error"] == "bpf map vanished"
    assert FakeSession.instances[0].stopped
    FakeSession.fail_poll = None
    call(srv, "/api/start", {"iface": "ext0", "timespan": 30, "model": "ALL"})
    assert call(srv, "/api/flows")[1]["error"] is None


def test_never_block_passed_to_session(monkeypatch, tmp_path: Path):
    """UiServer hands --never-block CIDRs to every agent.Session."""
    (tmp_path / "ext0").mkdir()
    monkeypatch.setattr(agent, "SYS_NET", tmp_path)
    monkeypatch.setattr(agent, "Session", FakeSession)
    monkeypatch.setattr(webui.replay, "pick", lambda n: [])
    FakeSession.instances = []
    server = webui.UiServer(("127.0.0.1", 0), "ALL", ["10.0.0.0/8", "192.168.1.1/32"])
    try:
        server.capture.start("ext0", 30, "ALL")
        assert FakeSession.instances[0].never_block == ("10.0.0.0/8", "192.168.1.1/32")
    finally:
        server.capture.stop()
        server.server_close()


def test_sigterm_handler_shuts_server_down():
    """The SIGTERM handler ends serve_forever from another thread."""
    server = webui.UiServer(("127.0.0.1", 0), "ALL")
    loop = threading.Thread(target=server.serve_forever)
    loop.start()
    try:
        webui.sigterm_handler(server)(15, None)
        loop.join(5)
        assert not loop.is_alive()
    finally:
        server.server_close()


def test_never_block_cli_default(monkeypatch):
    """--never-block is repeatable and defaults to an empty list."""
    seen = {}

    class Stop(Exception):
        """Raised by the fake server to end main()."""

    def fake(addr, model, never_block):
        seen.update(addr=addr, model=model, never_block=never_block)
        raise Stop

    monkeypatch.setattr(webui, "UiServer", fake)
    monkeypatch.setattr(webui, "setup_logging", lambda _p: None)
    for argv, expected in (([], []), (["--never-block", "10.0.0.0/8", "--never-block",
                                       "1.2.3.4/32"], ["10.0.0.0/8", "1.2.3.4/32"])):
        with pytest.raises(Stop):
            webui.main(argv)
        assert seen["never_block"] == expected


@pytest.mark.parametrize("bad", ["10.0.0.1/8", "not-an-ip", "2001:db8::/32"])
def test_never_block_cli_rejects_bad_cidr(bad: str) -> None:
    """An invalid --never-block value stops the UI at startup with a usage error."""
    with pytest.raises(SystemExit) as exc:
        webui.main(["--never-block", bad])
    assert exc.value.code == 2
