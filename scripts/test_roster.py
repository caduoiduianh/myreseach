"""Controller checks with simulated services and temporary flag mounts."""
import os
import threading
import time
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "core_services/game_controller"))
with patch.dict(os.environ, NUM_TEAMS="25", ADMIN_SECRET_KEY="fixture"), \
        patch.dict(sys.modules, requests=Mock()):
    import host_bot as bot


class RosterTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        bot.ROOT = Path(directory.name)
        bot.requests.reset_mock()
        self.rows = [dict(infraId=i, teamId=f"{i:024x}", name=f"Team{i}") for i in range(1, 26)]
        bot.requests.get.return_value.json.return_value = self.rows
        for i in range(1, 26):
            for path in bot.flag_files(i):
                path.parent.mkdir(exist_ok=True)
                path.write_text("original")
        probes = patch.object(bot, "check_service", return_value=True)
        self.check = probes.start()
        self.addCleanup(probes.stop)

    def test_restart_reorder_rename(self):
        original = bot.preflight()
        self.assertEqual(self.check.call_count, 75)
        self.rows.reverse()
        self.rows[0]["name"] = "Renamed"
        self.assertEqual(bot.preflight(), original)
        rows = [dict(t, flags=[f"{i * 3 + j:036x}" for j in range(3)]) for i, t in enumerate(original)]
        with patch.object(bot, "round_request", side_effect=[{"rows": rows}, {"success": True}]) as send:
            self.assertTrue(bot.update_flags(original, 0))
            self.assertEqual(send.call_args.kwargs["files"], [r["flags"] for r in rows])
        for row in rows:
            self.assertEqual(row["flags"], [p.read_text() for p in bot.flag_files(row["infraId"])])

    def test_detect_file_drift(self):
        teams = bot.preflight()
        bot.flag_files(25)[1].write_text("changed")
        bot.flag_files(25)[2].unlink()
        error = dict(infraId=25, services=["crypto", "reverse"])
        with patch.object(bot, "round_request", return_value={"success": False, "errors": [error]}) as send:
            self.assertFalse(bot.verify_files(teams, 1))
            self.assertEqual(send.call_args.kwargs["files"][-1], ["original", "changed", None])

    def test_server_clock_controls_bot(self):
        bot.READY = bot.ROOT / "ready"
        phases = [("waiting", 0), ("waiting", 0), ("running", 0), ("paused", 0),
                  ("running", 0), ("running", 1), ("running", 2), ("ended", 2)]
        states = [dict(phase=phase, tick=tick) for phase, tick in phases]
        worker = Mock()
        worker.submit.side_effect = lambda fn, *args: Mock(result=Mock(return_value=fn(*args)))
        with patch.object(bot, "ThreadPoolExecutor") as pool, patch.object(bot, "match_clock", side_effect=states), patch.object(bot.time, "sleep"), \
                patch.object(bot, "update_flags") as rotate, patch.object(bot, "run_checks") as checks:
            pool.return_value.__enter__.return_value = worker
            bot.main()
        self.assertEqual(rotate.call_count, 2)
        self.assertEqual([call.args[1] for call in checks.call_args_list], [0, 1, 2])
        self.assertFalse(bot.READY.exists())

    def test_bounded_sla_and_infrastructure_failure(self):
        teams = bot.fetch_teams_config()
        lock = threading.Lock()
        running = peak = 0

        def probe(slot, key):
            nonlocal running, peak
            with lock:
                running += 1
                peak = max(peak, running)
            time.sleep(0.01)
            with lock:
                running -= 1
            return None if slot == 2 else slot != 3

        self.check.side_effect = probe
        bot.requests.post.return_value.status_code = 200
        self.assertTrue(bot.run_checks(teams, 1))
        self.assertTrue(1 < peak <= 15)
        self.assertEqual(self.check.call_count, 75)
        reports = {c.kwargs["json"]["infraId"]: c.kwargs["json"]["services"]
                   for c in bot.requests.post.call_args_list}
        self.assertEqual(len(reports), 24)
        self.assertNotIn(2, reports)
        self.assertFalse(any(reports[3].values()))

    def test_bad_assignments(self):
        for bad in [self.rows[:-1], self.rows[1:] + [self.rows[1]],
                    self.rows[1:] + [dict(self.rows[0], infraId=26)],
                    self.rows[1:] + [dict(self.rows[0], teamId=self.rows[1]["teamId"])]]:
            bot.requests.get.return_value.json.return_value = bad
            with self.assertRaises(ValueError):
                bot.preflight()
        bot.requests.post.assert_not_called()

    def test_missing_service_or_mount(self):
        self.check.side_effect = lambda i, key: (i, key) != (25, "reverse")
        with self.assertRaisesRegex(RuntimeError, "team25_reverse"):
            bot.preflight()
        bot.flag_files(25)[2].unlink()
        with self.assertRaisesRegex(RuntimeError, "mount"):
            bot.preflight()
        self.assertEqual(bot.flag_files(1)[0].read_text(), "original")
        bot.requests.post.assert_not_called()

    def test_replaced_team_blocks_rotation(self):
        teams = bot.preflight()
        self.rows[-1]["teamId"] = "f" * 24
        with self.assertRaises(RuntimeError):
            bot.update_flags(teams, 0)
        bot.requests.post.assert_not_called()
        self.assertEqual(bot.flag_files(1)[0].read_text(), "original")


if __name__ == "__main__":
    unittest.main()
