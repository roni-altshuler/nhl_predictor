from __future__ import annotations

import hashlib
import importlib.util
import json
import os
import subprocess
import sys
import tempfile
import unittest
from collections import Counter
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts/export_archive.py"
SNAPSHOT = ROOT / "web/public/data/archive.json"
SPEC = importlib.util.spec_from_file_location("export_archive", SCRIPT)
assert SPEC is not None and SPEC.loader is not None
EXPORT = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(EXPORT)


class ArchiveTests(unittest.TestCase):
    def test_public_schema_and_provenance(self) -> None:
        raw = SNAPSHOT.read_bytes()
        self.assertEqual(hashlib.sha256(raw).hexdigest(),
                         "01bb970c2200ad1dfc7cc41b4ee0fcdbe7f2d7f254ec1c560b34622137ef72e7")
        archive = json.loads(raw)
        self.assertEqual(set(archive), {"schemaVersion", "kind", "source", "teams", "seasons"})
        self.assertEqual((archive["schemaVersion"], archive["kind"]), (1, "observed-results"))
        self.assertEqual(archive["source"], EXPORT.SOURCE)
        self.assertEqual(archive["teams"], EXPORT.TEAMS)
        self.assertEqual(len(set(archive["teams"].values())), 31)
        for code in archive["teams"]:
            self.assertRegex(code, r"^[A-Z]{3}$")

    def test_public_coverage_and_historical_results(self) -> None:
        archive = json.loads(SNAPSHOT.read_bytes())
        first, second = archive["seasons"]
        self.assertEqual((first["id"], second["id"]), ("20172018", "20182019"))
        self.assertEqual(first["games"][-1], ["2018-06-07", "P", "WSH", "VGK", 4, 3, "REG", False])
        self.assertEqual(second["games"][-1], ["2019-06-12", "P", "STL", "BOS", 4, 1, "REG", False])
        self.assertIn(["2017-11-10", "R", "OTT", "COL", 4, 3, "OT", True], first["games"])
        self.assertIn(["2018-10-06", "R", "EDM", "NJD", 2, 5, "REG", True], second["games"])
        for season, playoffs, shootouts, neutral in [(first, 84, 103, 2), (second, 87, 87, 3)]:
            games = season["games"]
            self.assertEqual(set(season), {"id", "through", "games"})
            self.assertEqual(season["through"], games[-1][0])
            self.assertEqual(games, sorted(games, key=lambda row: (row[0], row[2], row[3])))
            self.assertEqual(Counter(g[1] for g in games), {"R": 1271, "P": playoffs})
            self.assertEqual(sum(g[6] == "SO" for g in games), shootouts)
            self.assertEqual(sum(g[7] for g in games), neutral)
            counts = Counter(team for g in games if g[1] == "R" for team in g[2:4])
            self.assertEqual(counts, dict.fromkeys(archive["teams"], 82))
            self.assertEqual(len({(g[0], t) for g in games for t in g[2:4]}), len(games) * 2)
            for day, phase, away, home, ag, hg, decision, is_neutral in games:
                self.assertIs(type(is_neutral), bool)
                self.assertIn(away, archive["teams"])
                self.assertIn(home, archive["teams"])
                self.assertNotEqual(ag, hg)
                if decision != "REG":
                    self.assertEqual(abs(ag - hg), 1)
                if phase == "P":
                    self.assertNotEqual(decision, "SO")
            # Rebuild in reverse order to check deterministic sorting and bracket validation.
            reversed_games = [EXPORT.Game(*g) for g in reversed(games)]
            rebuilt = EXPORT.season(season["id"][4:], reversed_games)
            self.assertEqual(json.loads(json.dumps(rebuilt)), season)

    def test_parser_preserves_shootout_goal_and_rejects_bad_labels(self) -> None:
        row = ["Buffalo Sabres", "Montreal Canadiens", "1507161600", "agent_a",
               "2", "3", "2018", "0", "SO", "agent_b"]
        self.assertEqual(EXPORT.parse_game(row), ("2017-10-05", "R", "MTL", "BUF", 3, 2, "SO", False))
        for index, value in [(0, "Unknown"), (0, row[1]), (2, "1507161601"), (3, "agent_b"),
                             (4, "3"), (4, "-1"), (5, "4"), (5, ""), (6, "2020"), (7, "1"),
                             (7, "yes"), (8, "2OT"), (8, "unknown"), (9, "agent_a"), (9, "")]:
            bad = row.copy()
            bad[index] = value
            with self.subTest(column=index, value=value), self.assertRaises(ValueError):
                EXPORT.parse_game(bad)

    def test_rejects_incomplete_season_duplicate_date_and_invalid_series(self) -> None:
        first = json.loads(SNAPSHOT.read_bytes())["seasons"][0]
        games = [EXPORT.Game(*g) for g in first["games"]]
        with self.assertRaisesRegex(ValueError, "coverage"):
            EXPORT.season("2018", games[:-1])
        with self.assertRaisesRegex(ValueError, "Duplicate team date"):
            EXPORT.season("2018", [games[0], games[0], *games[2:]])
        with self.assertRaisesRegex(ValueError, "41 home"):
            EXPORT.season("2018", [games[0]._replace(home="BOS"), *games[1:]])
        with self.assertRaisesRegex(ValueError, "fourth win"):
            EXPORT.season("2018", [*games[:-1], games[-1]._replace(away_goals=2)])
        with self.assertRaisesRegex(ValueError, "fourth win"):
            EXPORT.validate_playoffs([*games[1271:], games[-1]._replace(day="2018-06-09")])

    def test_pins_size_hash_header_and_row_count(self) -> None:
        for size in (0, EXPORT.SIZE):
            with self.assertRaisesRegex(ValueError, "size or SHA-256"):
                EXPORT.archive_bytes(bytes(size))
        # Simulate a newly pinned input with an incompatible structure.
        for raw, reason in [(b"season,date\n", "columns"),
                            ((",".join(EXPORT.HEADER) + "\n").encode(), "row count")]:
            with (patch.object(EXPORT, "SIZE", len(raw)),
                  patch.dict(EXPORT.SOURCE, sha256=hashlib.sha256(raw).hexdigest()),
                  self.assertRaisesRegex(ValueError, reason)):
                EXPORT.archive_bytes(raw)

    def test_output_and_input_safety_and_exact_check(self) -> None:
        with tempfile.TemporaryDirectory() as temp, patch.object(EXPORT, "ROOT", Path(temp).resolve()):
            target = EXPORT.ROOT / "web/public/data/archive.json"
            target.parent.mkdir(parents=True)
            source = EXPORT.ROOT / "source.csv"
            source.write_bytes(b"preserve")
            with self.assertRaisesRegex(ValueError, "collision"):
                EXPORT.export(target, False)
            target.symlink_to(source)
            with self.assertRaisesRegex(ValueError, "Unsafe"):
                EXPORT.export(source, False)
            target.unlink()
            target.hardlink_to(source)
            with self.assertRaisesRegex(ValueError, "regular output"):
                EXPORT.export(source, False)
            target.unlink()
            with (patch.object(EXPORT, "SIZE", source.stat().st_size),
                  patch.object(EXPORT, "archive_bytes", return_value=b"{}\n")):
                EXPORT.export(source, False)
                EXPORT.export(source, True)
                target.write_bytes(b"{}\r\n")
                with self.assertRaisesRegex(ValueError, "differs"):
                    EXPORT.export(source, True)
                self.assertEqual(target.read_bytes(), b"{}\r\n")
                self.assertEqual(source.read_bytes(), b"preserve")

    @unittest.skipUnless(os.environ.get("NHL_ARCHIVE"), "Optional private source comparison")
    def test_check_cli_against_local_csv(self) -> None:
        command = [sys.executable, str(SCRIPT), "--source", os.environ["NHL_ARCHIVE"], "--check"]
        result = subprocess.run(command, capture_output=True, text=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stderr)
