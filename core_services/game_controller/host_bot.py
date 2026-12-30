import os
from pathlib import Path
import re
import socket
import time
import uuid

import requests
import schedule

NUM_TEAMS = int(os.environ["NUM_TEAMS"])
SCOREBOARD_API = os.getenv("API_URL", "http://ctf_core:3000") + "/api/internal"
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
        if service == "web":
            with requests.get(f"http://{host}:8000", timeout=3, allow_redirects=False, stream=True) as response:
                return response.status_code == 200
        port = 1337 if service == "reverse" else 9003
        with socket.create_connection((host, port), timeout=3) as connection:
            return service == "crypto" or b"Welcome!" in connection.recv(1024)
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


def update_flags(teams):
    if fetch_teams_config() != teams:
        raise RuntimeError("Roster changed. Stop and verify machine assignments.")
    for team in teams:
        values = [str(uuid.uuid4()) for _ in FILES]
        for path, value in zip(flag_files(team["infraId"]), values):
            with path.open("r+") as output:
                output.write(value)
                output.truncate()
        requests.post(f"{SCOREBOARD_API}/update-flag", json={**team, "flags": values},
                      headers=HEADERS, timeout=5).raise_for_status()


def run_checks(teams):
    tick = int(time.time() // 30)
    for team in teams:
        status = {key: check_service(team["infraId"], key) for key in SERVICES}
        print(f"Machine {team['infraId']} | {status}")
        requests.post(f"{SCOREBOARD_API}/update-status",
                      json={**team, "services": status, "tick": tick},
                      headers=HEADERS, timeout=5).raise_for_status()


def main():
    READY.unlink(missing_ok=True)
    teams = preflight()
    update_flags(teams)
    schedule.every(60).seconds.do(update_flags, teams)
    schedule.every(30).seconds.do(run_checks, teams)
    READY.touch()
    print(f"Ready: {len(teams)} teams")
    while True:
        schedule.run_pending()
        time.sleep(1)


if __name__ == "__main__":
    main()
