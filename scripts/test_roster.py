"""Controller checks with simulated services and temporary flag mounts."""
import os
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
        bot.update_flags(original)
        self.assertEqual(bot.requests.post.call_count, 25)
        for team, call in zip(original, bot.requests.post.call_args_list):
            body = call.kwargs["json"]
            self.assertEqual(body["teamId"], team["teamId"])
            self.assertEqual(body["flags"], [p.read_text() for p in bot.flag_files(team["infraId"])])

    def test_server_clock_controls_bot(self):
        bot.READY = bot.ROOT / "ready"
        phases = [("waiting", 0), ("waiting", 0), ("running", 0), ("paused", 0),
                  ("running", 0), ("running", 1), ("running", 2), ("ended", 2)]
        states = [dict(phase=phase, tick=tick) for phase, tick in phases]
        with patch.object(bot, "match_clock", side_effect=states), patch.object(bot.time, "sleep"), \
                patch.object(bot, "update_flags") as rotate, patch.object(bot, "run_checks") as checks:
            bot.main()
        self.assertEqual(rotate.call_count, 2)
        self.assertEqual([call.args[1] for call in checks.call_args_list], [0, 1, 2])
        self.assertFalse(bot.READY.exists())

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
            bot.update_flags(teams)
        bot.requests.post.assert_not_called()
        self.assertEqual(bot.flag_files(1)[0].read_text(), "original")


if __name__ == "__main__":
    unittest.main()
