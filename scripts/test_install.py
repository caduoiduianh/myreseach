"""Run with python3 scripts/test_install.py. No containers are started."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

import bcrypt

ROOT = Path(__file__).resolve().parents[1]


class InstallationTest(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        shutil.copytree(ROOT / "scripts", self.root / "scripts")
        (self.root / "challenge_templates").symlink_to(ROOT / "challenge_templates")
        self.env = {key: os.environ[key] for key in ("PATH", "HOME")}
        self.env["PYTHONPATH"] = os.environ.get("PYTHONPATH", "")

    def execute(self, *args, success=True):
        result = subprocess.run(args, cwd=self.root, env=self.env, capture_output=True)
        self.assertEqual(result.returncode == 0, success, args[0])
        return result.stdout

    def test_new_and_existing_installation(self):
        init = [sys.executable, "scripts/init_secrets.py", "--host", "192.168.56.102", "--teams", "25"]
        build = [sys.executable, "scripts/build_infra.py"]
        config = ["docker", "compose", "--profile", "game_logic", "config", "--format", "json"]
        self.execute(*init)
        self.execute(*init, success=False)
        for name in (".env", "secrets/operator.json", "secrets/teams.json"):
            self.assertEqual((self.root / name).stat().st_mode & 0o777, 0o600)
        operator = json.loads((self.root / "secrets/operator.json").read_text())
        self.execute(*build)
        self.execute(sys.executable, "scripts/build_vpn.py")
        services = json.loads(self.execute(*config))["services"]
        self.assertEqual(len(services), 104)
        core = services["ctf_core"]
        self.assertTrue((self.root / "scripts/player.nginx").is_file())
        self.assertTrue((self.root / "scripts/vpn_acl.sh").is_file())
        self.assertEqual(core["ports"][0]["host_ip"], "127.0.0.1")
        self.assertTrue(all(not service.get("ports") for key, service in services.items() if key != "ctf_core"))
        self.assertEqual(core["user"], "1001:1001")
        self.assertNotIn("docker.sock", json.dumps(services))
        self.assertNotIn("team_data", json.dumps(core))
        self.assertEqual(set(services["ctf_mongo"]["networks"]), {"database"})
        self.assertNotIn("database", services["game_bot"]["networks"])
        self.assertEqual(len(services["game_bot"]["volumes"]), 75)
        addresses = dict(item.split("=", 1) if "=" in item else item.split(":", 1)
                         for item in services["game_bot"]["extra_hosts"])
        self.assertEqual(len(addresses), 75)
        for i in range(1, 26):
            self.assertNotIn("_flag.txt", json.dumps(services[f"team{i}_box"]))
            for kind in ("web", "crypto", "reverse"):
                name = f"team{i}_{kind}"
                service = services[name]
                self.assertEqual(set(service["networks"]), {"arena"})
                self.assertEqual(addresses[name], service["networks"]["arena"]["ipv4_address"])
                self.assertEqual(service["environment"]["SIGNAL_NAME"], name)
                self.assertEqual(service["restart"], "unless-stopped")
                mounts = {v["target"]: v for v in service["volumes"]}
                self.assertTrue(mounts["/run/ctf-signals"]["read_only"])
                self.assertTrue(mounts["/app/flag.txt"]["read_only"])
                self.assertEqual(service["pids_limit"], 128)
        env = {k: v.get("environment", {}) for k, v in services.items()}
        self.assertTrue(env["game_bot"]["ADMIN_SECRET_KEY"] == env["ctf_core"]["ADMIN_SECRET_KEY"])
        self.assertNotIn(env["ctf_mongo"]["MONGO_INITDB_ROOT_PASSWORD"], env["ctf_core"]["MONGODB_URI"])
        # Compose config re-escapes literal dollars for round-tripping.
        self.assertTrue(bcrypt.checkpw(operator["admin"].encode(), env["ctf_mongo"]["ADMIN_PASSWORD_HASH"].replace("$$", "$").encode()))
        vpn = json.loads(self.execute("docker", "compose", "-f", "docker-compose-wg.yml",
                                     "config", "--format", "json"))["services"]["ctf_vpn"]
        self.assertEqual(vpn["environment"]["WG_POST_UP"], "sh /opt/ctf-acl.sh")
        self.assertEqual(vpn["environment"]["WG_ALLOWED_IPS"], "10.8.0.1/32")
        self.assertEqual(len(vpn["networks"]), 28)
        self.assertTrue(bcrypt.checkpw(operator["vpn"].encode(), vpn["environment"]["PASSWORD_HASH"].replace("$$", "$").encode()))
        passwords = {env[f"team{i}_box"]["USER_PASSWORD"] for i in range(1, 26)}
        self.assertEqual(len(passwords), 25)
        self.assertTrue(all(p not in (self.root / "docker-compose.yml").read_text() for p in passwords))
        marker = self.root / "team_data/team_1/web/local-edit"
        marker.write_text("preserve me")
        self.execute(*build)
        self.assertEqual(marker.read_text(), "preserve me")
        flag = self.root / "team_data/team_1/web_flag.txt"
        flag.rename(flag.with_suffix(".bak"))
        self.execute(*build, success=False)
        self.assertEqual(marker.read_text(), "preserve me")
        (self.root / ".env").rename(self.root / "disabled")
        self.execute(*config, success=False)


if __name__ == "__main__":
    unittest.main()
