import os
from pathlib import Path
import re
import socket
import time
from concurrent.futures import ThreadPoolExecutor

import requests

NUM_TEAMS = int(os.environ["NUM_TEAMS"])
API = os.getenv("API_URL", "http://ctf_core:3000") + "/api"
SCOREBOARD_API = API + "/internal"
HEADERS = {"x-admin-token": os.environ["ADMIN_SECRET_KEY"]}
ROOT = Path("/challenges")
READY = Path("/tmp/ctf-ready")
SERVICES = ("web", "crypto", "reverse")
FILES = ("web_flag.txt", "cry_flag.txt", "rev_flag.txt")


def fetch_teams_config():
    response = requests.get(f"{SCOREBOARD_API}/teams", headers=HEADERS, timeout=5)
    response.raise_for_status()
    rows = response.json()
    if not 1 <= NUM_TEAMS <= 25 or not isinstance(rows, list) or len(rows) != NUM_TEAMS:
        raise ValueError("Incomplete roster")
    ids = {}
    for row in rows:
        if not isinstance(row, dict):
            raise ValueError("Invalid roster entry")
        slot, team = row.get("infraId"), row.get("teamId")
        if (type(slot) is not int or not 1 <= slot <= NUM_TEAMS or slot in ids
                or not isinstance(team, str) or not re.fullmatch("[0-9a-f]{24}", team)
                or team in ids.values()):
            raise ValueError("Invalid or duplicate machine assignment")
        ids[slot] = team
    return [{"infraId": i, "teamId": ids[i]} for i in sorted(ids)]


def flag_files(slot):
    return [ROOT / f"team_{slot}" / name for name in FILES]


def check_service(slot, service):
    host = f"team{slot}_{service}"
    try:
        address = socket.gethostbyname(host)
    except socket.gaierror:
        # Docker DNS failures are not evidence of a failed team service.
        return None
    try:
        if service == "web":
            with requests.get(f"http://{address}:8000", timeout=2, allow_redirects=False, stream=True) as response:
                return response.status_code == 200 and b"<form" in response.raw.read(4096)
        port = 1337 if service == "reverse" else 9003
        with socket.create_connection((address, port), timeout=2) as connection:
            expected = b"Option:" if service == "crypto" else b"Your password:"
            data = b""
            deadline = time.monotonic() + 2
            while expected not in data and len(data) < 2048:
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    return False
                connection.settimeout(remaining)
                chunk = connection.recv(512)
                if not chunk:
                    return False
                data += chunk
            return expected in data and (b"Secure Service" if service == "crypto" else b"Welcome!") in data
    except (OSError, requests.RequestException):
        return False


def preflight():
    teams = fetch_teams_config()
    for team in teams:
        slot = team["infraId"]
        for path in flag_files(slot):
            if not path.is_file() or path.is_symlink() or not os.access(path, os.W_OK):
                raise RuntimeError(f"Missing or unwritable flag mount: {path}")
        for service in SERVICES:
            if not check_service(slot, service):
                raise RuntimeError(f"Service not ready: team{slot}_{service}")
    return teams


def round_request(teams, round_no, action, **extra):
    body = {"round": round_no, "teamIds": [t["teamId"] for t in teams], "action": action, **extra}
    response = requests.post(f"{SCOREBOARD_API}/update-flag", json=body, headers=HEADERS, timeout=10)
    response.raise_for_status()
    return response.json()


def verify_files(teams, round_no):
    files = []
    for team in teams:
        values = []
        for path in flag_files(team["infraId"]):
            try:
                if path.is_symlink() or not path.is_file():
                    raise OSError("Invalid flag mount")
                with path.open("rb") as source:
                    values.append(source.read(128).decode("ascii"))
            except (OSError, UnicodeError):
                values.append(None)
        files.append(values)
    report = round_request(teams, round_no, "verify", files=files)
    if not report["success"]:
        for error in report["errors"]:
            print(f"Flag mismatch on machine {error['infraId']}: {error['services']}")
    return report["success"]


def update_flags(teams, round_no):
    if fetch_teams_config() != teams:
        raise RuntimeError("Roster changed. Stop and verify machine assignments.")
    rows = round_request(teams, round_no, "prepare")["rows"]
    if len(rows) != len(teams):
        raise RuntimeError("Incomplete flag round")
    for team, row in zip(teams, rows):
        if (any(row[key] != team[key] for key in ("infraId", "teamId"))
                or len(row["flags"]) != len(FILES)
                or any(not re.fullmatch("[0-9a-f-]{36}", value) for value in row["flags"])):
            raise RuntimeError("Invalid service assignment")
    for row in rows:
        for path, value in zip(flag_files(row["infraId"]), row["flags"]):
            try:
                # Keep the inode used by the read-only service bind mount.
                with open(path, "r+b", opener=lambda p, flags: os.open(p, flags | os.O_NOFOLLOW)) as output:
                    output.write(value.encode("ascii"))
                    output.truncate()
            except OSError:
                print(f"Unable to write {path}")
    return verify_files(teams, round_no)


def run_checks(teams, tick):
    started = time.monotonic()
    with ThreadPoolExecutor(max_workers=15) as probes:
        jobs = [(team, {key: probes.submit(check_service, team["infraId"], key) for key in SERVICES})
                for team in teams]
        reports = [(team, {key: task.result() for key, task in tasks.items()}) for team, tasks in jobs]

    def send(report):
        team, status = report
        if None in status.values():
            print(f"Infrastructure error on machine {team['infraId']}. Skipping SLA.")
            return True
        try:
            response = requests.post(f"{SCOREBOARD_API}/update-status",
                                     json={**team, "services": status, "tick": tick},
                                     headers=HEADERS, timeout=2)
            if response.status_code == 409:
                return False
            response.raise_for_status()
            return True
        except requests.RequestException:
            print(f"Report failed for machine {team['infraId']}. Retrying within this tick.")
            return False

    with ThreadPoolExecutor(max_workers=5) as writers:
        results = list(writers.map(send, reports))
    print(f"SLA {tick} completed in {time.monotonic() - started:.3f}s")
    return all(results)


def match_clock():
    response = requests.get(f"{API}/match", timeout=5)
    response.raise_for_status()
    return response.json()


def report_ready(teams):
    requests.post(f"{SCOREBOARD_API}/ready", json={"teamIds": [t["teamId"] for t in teams]},
                  headers=HEADERS, timeout=5).raise_for_status()


def main():
    READY.unlink(missing_ok=True)
    teams = preflight()
    last_rotation = checked = -1
    last_verify = 0
    pending = None
    # Slow SLA probes must not block flag expiry or file verification.
    with ThreadPoolExecutor(max_workers=1) as worker:
        while True:
            state = match_clock()
            tick = state["tick"]
            round_no = tick // 2
            if state["phase"] == "ended":
                READY.unlink(missing_ok=True)
                return
            if round_no != last_rotation:
                synced = update_flags(teams, round_no)
                last_rotation = round_no
            elif time.monotonic() - last_verify >= 10:
                synced = verify_files(teams, round_no)
            else:
                synced = None
            if synced is not None:
                if synced:
                    if state["phase"] == "waiting":
                        if preflight() != teams:
                            raise RuntimeError("Roster changed. Restart the controller.")
                        report_ready(teams)
                    READY.touch()
                else:
                    READY.unlink(missing_ok=True)
                last_verify = time.monotonic()
            if pending and pending.done():
                if not pending.result():
                    checked = -1
                pending = None
            if state["phase"] == "running" and tick != checked and not pending:
                pending = worker.submit(run_checks, teams, tick)
                checked = tick
            time.sleep(1)


if __name__ == "__main__":
    main()
