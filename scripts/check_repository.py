"""Fail closed on known local material without printing its contents."""
from pathlib import PurePosixPath
import subprocess
import sys

excluded = {"audit", ".aws", ".codex", ".agents", "secrets", "ssh_keys", "wireguard",
            "vpn_data", "team_data", "venv", ".venv", "node_modules", ".next"}
forbidden = {"TIEN_DO.md", "db.gz", "files.tar.gz", "id_rsa", "id_ed25519", "flag.txt", "docker-compose.yml", "docker-compose-wg.yml"}
bad = []
paths = subprocess.check_output(["git", "ls-files", "-z"]).decode().split("\0")
for name in filter(None, paths):
    path = PurePosixPath(name)
    if (excluded.intersection(path.parts) or path.name in forbidden or
            path.suffix in {".pem", ".key", ".p12", ".pfx"} or
            (path.name.startswith(".env") and path.name != ".env.example") or
            path.name.startswith(("privatekey-", "presharedkey-"))):
        bad.append(name)
if bad:
    sys.exit(f"Refusing {len(bad)} tracked private or generated files. Check git ls-files.")
scan = subprocess.run(["git", "grep", "--cached", "-I", "-q", "-E",
                       "-e", "-----BEGIN (OPENSSH |RSA |EC |DSA |ENCRYPTED )?PRIVATE KEY-----",
                       "-e", "mongodb(\\+srv)?://[^/: ]+:[a-zA-Z0-9._-]+@", "--"])
if scan.returncode != 1:
    sys.exit("Secret pattern found or scan failed. Inspect the index privately.")
print("Tracked paths and basic credential patterns checked.")
