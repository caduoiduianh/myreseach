"""Read only the non-secret topology values from the generated Compose env file."""
import ipaddress
import os
from pathlib import Path


def topology():
    values = {}
    if Path(".env").is_file():
        for line in Path(".env").read_text().splitlines():
            key, _, value = line.partition("=")
            if key in {"NUM_TEAMS", "HOST_IP"}:
                values[key] = value.strip().strip("'")
    count = int(os.getenv("NUM_TEAMS", values.get("NUM_TEAMS", "4")))
    if not 1 <= count <= 25:
        raise ValueError("NUM_TEAMS must be between 1 and 25")
    host = ipaddress.IPv4Address(os.getenv("HOST_IP", values.get("HOST_IP", "127.0.0.1")))
    return count, str(host)
