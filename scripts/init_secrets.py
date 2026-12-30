"""Create operator-only files for a NEW installation. Never rotate an existing DB here."""
import argparse
import ipaddress
import json
import os
from pathlib import Path
import secrets

import bcrypt


def password():
    return secrets.token_hex(24)


def hashed(value):
    return bcrypt.hashpw(value.encode(), bcrypt.gensalt(rounds=12, prefix=b"2a")).decode()


def create(path, content):
    with path.open("x", encoding="utf8") as target:
        target.write(content)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", required=True, type=ipaddress.IPv4Address)
    parser.add_argument("--teams", required=True, type=int, choices=range(2, 26))
    args = parser.parse_args()
    if args.host.is_unspecified or args.host.is_multicast:
        parser.error("Use the IPv4 address of the lab host")
    os.chdir(Path(__file__).resolve().parents[1])
    os.umask(0o077)
    if any(os.path.lexists(p) for p in (".env", "secrets", "team_data", "vpn_data",
                                       "docker-compose.yml", "docker-compose-wg.yml")):
        parser.error("Existing deployment files found. Refusing to overwrite or reset credentials.")
    admin, vpn = password(), password()
    env = {"HOST_IP": str(args.host), "NUM_TEAMS": args.teams,
           "MONGO_ROOT_PASSWORD": password(), "MONGO_APP_PASSWORD": password(),
           "ADMIN_SECRET_KEY": password(), "ADMIN_PASSWORD_HASH": hashed(admin),
           "WG_PASSWORD_HASH": hashed(vpn)}
    teams = []
    for i in range(1, args.teams + 1):
        env[f"TEAM_{i}_SSH_PASSWORD"] = password()
        teams.append(dict(name=f"Team{i}", username=f"team{i}", password=password()))
    Path("secrets").mkdir(mode=0o700)
    create(Path("secrets/operator.json"), json.dumps(dict(admin=admin, vpn=vpn), indent=2))
    create(Path("secrets/teams.json"), json.dumps(teams, indent=2))
    # Single quotes keep bcrypt dollar signs literal in Docker Compose.
    create(Path(".env"), "".join(f"{key}='{value}'\n" for key, value in env.items()))
    print("Created local .env and secrets/. Store securely. Existing accounts are unchanged.")


if __name__ == "__main__":
    main()
