"""Loopback fixtures only. Run the actual probes without deploying challenge code."""
import os
import socketserver
import sys
import threading
from contextlib import ExitStack
from pathlib import Path
from unittest.mock import patch, Mock
from time import monotonic

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "core_services/game_controller"))
with patch.dict(os.environ, NUM_TEAMS="25", ADMIN_SECRET_KEY="fixture"):
    import host_bot as bot


class Fixture(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True
    request_queue_size = 64


class Handler(socketserver.BaseRequestHandler):
    def handle(self):
        if self.server.kind == "web":
            self.request.recv(2048)
            body = self.server.page
            self.request.sendall(b"HTTP/1.0 200 OK\r\nContent-Length: %d\r\n\r\n" % len(body) + body)
        else:
            banner = b"Welcome!\nYour password:" if self.server.kind == "reverse" else b"Secure Service\nOption:"
            self.request.sendall(banner)


def exercise(size):
    hosts = {}
    reports = []
    def submit(*args, **kwargs):
        reports.append(kwargs["json"])
        return Mock(status_code=200)

    with ExitStack() as stack:
        servers = []
        for slot in range(1, size + 1):
            addr = "127.0.0." + str(slot + 10)
            for kind, port in zip(bot.SERVICES, [8000, 9003, 1337]):
                server = stack.enter_context(Fixture((addr, port), Handler))
                server.page = b"<form>original</form>"
                server.kind = kind
                hosts[f"team{slot}_{kind}"] = addr
                threading.Thread(target=server.serve_forever, args=(.02,), daemon=True).start()
                stack.callback(server.shutdown)
                servers.append(server)
        teams = [dict(teamId=f"{i:024x}", infraId=i) for i in range(1, size + 1)]
        stack.enter_context(patch.object(bot.socket, "gethostbyname", side_effect=hosts.__getitem__))
        stack.enter_context(patch.object(bot.requests, "post", side_effect=submit))
        stack.enter_context(patch.dict(os.environ, NO_PROXY="*", no_proxy="*"))
        original = servers[0].page
        durations = []
        for tick in range(30):
            if tick == 5:
                servers[0].page = b"<form>patched</form>"
            if tick == 10:
                try:
                    compile("def broken(", "<fixture>", "exec")
                except SyntaxError:
                    servers[0].page = b"build failed"
            if tick == 11:
                servers[0].page = original
            reports.clear()
            start = monotonic()
            assert bot.run_checks(teams, tick)
            durations.append(monotonic() - start)
            assert len(reports) == size
            for row in reports:
                assert row["tick"] == tick
                assert row["services"] == dict(web=not (tick == 10 and row["infraId"] == 1), crypto=True, reverse=True)
        assert max(durations) < 30
        print(f"{size} teams x 30 accelerated ticks, maximum {max(durations):.3f}s")


if __name__ == "__main__":
    for count in (2, 4, 25):
        exercise(count)
