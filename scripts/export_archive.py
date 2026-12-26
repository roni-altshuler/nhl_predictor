"""Export two seasons of observed results from a pinned, local IRW CSV."""
from __future__ import annotations

import argparse
import csv
import hashlib
import io
import json
import re
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, NamedTuple

ROOT = Path(__file__).resolve().parents[1]
SIZE = 5_424_182
ROWS = 66_118
HEADER = ["agent_a", "agent_b", "date", "homefield", "score_a", "score_b",
          "season", "playoff", "overtime", "winner"]
# Provenance belongs to this one capture. acquiredAt is the completed retrieval,
# not a time when a particular result first became available.
SOURCE = {
    "creator": "FiveThirtyEight",
    "catalog": "https://itemresponsewarehouse.org/tables/fivethirtyeight_nhl_1917_2023/",
    "license": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
    "sha256": "dbcf5ea3c8e4b0c9dfa0d5c838e0f0fee988961e912cd6afbce30f5a1a1ea05f",
    "acquiredAt": "2026-12-26T01:41:43Z",
    "version": "irw_competitions v7.4",
    "doi": "10.57761/c54f-m505",
}
# Local aliases for the historical names in these seasons only.
TEAMS = {
    "ANA": "Anaheim Ducks", "ARI": "Arizona Coyotes", "BOS": "Boston Bruins",
    "BUF": "Buffalo Sabres", "CAR": "Carolina Hurricanes", "CBJ": "Columbus Blue Jackets",
    "CGY": "Calgary Flames", "CHI": "Chicago Blackhawks", "COL": "Colorado Avalanche",
    "DAL": "Dallas Stars", "DET": "Detroit Red Wings", "EDM": "Edmonton Oilers",
    "FLA": "Florida Panthers", "LAK": "Los Angeles Kings", "MIN": "Minnesota Wild",
    "MTL": "Montreal Canadiens", "NJD": "New Jersey Devils", "NSH": "Nashville Predators",
    "NYI": "New York Islanders", "NYR": "New York Rangers", "OTT": "Ottawa Senators",
    "PHI": "Philadelphia Flyers", "PIT": "Pittsburgh Penguins", "SJS": "San Jose Sharks",
    "STL": "St. Louis Blues", "TBL": "Tampa Bay Lightning", "TOR": "Toronto Maple Leafs",
    "VAN": "Vancouver Canucks", "VGK": "Vegas Golden Knights", "WPG": "Winnipeg Jets",
    "WSH": "Washington Capitals",
}
CODES = {name: code for code, name in TEAMS.items()}
# The source uses ending years. Pin both phase boundaries to the reviewed file.
SEASONS = {
    "2018": ("20172018", "2017-10-04", "2018-04-08", "2018-04-11", "2018-06-07", 84),
    "2019": ("20182019", "2018-10-03", "2019-04-06", "2019-04-10", "2019-06-12", 87),
}


class Game(NamedTuple):
    day: str
    phase: str
    away: str
    home: str
    away_goals: int
    home_goals: int
    decision: str
    neutral: bool

    @property
    def winner(self) -> str:
        return self.home if self.home_goals > self.away_goals else self.away


def parse_game(row: list[str]) -> Game:
    a, b, stamp, field, ga, gb, ending, playoff, overtime, winner = row
    if ending not in SEASONS or playoff not in ("0", "1"):
        raise ValueError("Invalid season or phase")
    if not re.fullmatch(r"[0-9]{10}", stamp) or int(stamp) % 86400:
        raise ValueError("Expected Unix seconds at UTC midnight")
    day = datetime.fromtimestamp(int(stamp), timezone.utc).date().isoformat()
    # IRW retains the designated home team as A even for neutral games.
    if a not in CODES or b not in CODES or a == b or field not in ("agent_a", ""):
        raise ValueError("Invalid teams or home designation")
    if not all(re.fullmatch(r"0|[1-9][0-9]*", value) for value in (ga, gb)):
        raise ValueError("Invalid goal count")
    home, away = int(ga), int(gb)
    if home == away or winner != ("agent_a" if home > away else "agent_b"):
        raise ValueError("Final score and winner disagree")
    allowed = ("", "OT", "SO") if playoff == "0" else ("", "OT", "2OT", "3OT", "4OT")
    if overtime not in allowed or (overtime and abs(home - away) != 1):
        raise ValueError("Invalid overtime or shootout result")
    return Game(day, "P" if playoff == "1" else "R", CODES[b], CODES[a],
                away, home, overtime or "REG", field == "")


def validate_playoffs(games: list[Game]) -> None:
    """Each series ends on win four. Only winners advance, in chronological order."""
    series: dict[frozenset[str], list[Game]] = defaultdict(list)
    for game in games:
        series[frozenset((game.home, game.away))].append(game)
    stage: Counter[str] = Counter()
    rounds: Counter[int] = Counter()
    finished: dict[str, str] = {}
    for matches in series.values():  # first appearance order in the sorted games
        first, last = matches[0], matches[-1]
        a, b = first.home, first.away
        if (stage[a] < 0 or stage[a] != stage[b]
                or any(finished.get(team, "") >= first.day for team in (a, b))):
            raise ValueError("Invalid playoff advancement or overlapping series")
        if len(matches) > 7 or sum(g.winner == last.winner for g in matches) != 4:
            raise ValueError("Playoff series must end on the fourth win")
        rounds[stage[a]] += 1
        finished[a] = finished[b] = last.day
        stage[last.winner] += 1
        stage[b if last.winner == a else a] = -1
    if rounds != {0: 8, 1: 4, 2: 2, 3: 1}:
        raise ValueError("Incomplete playoff bracket")


def season(ending: str, games: list[Game]) -> dict[str, Any]:
    key, start, end, playoffs_start, through, count = SEASONS[ending]
    games = sorted(games, key=lambda g: (g.day, g.away, g.home))
    regular, playoffs = games[:1271], games[1271:]
    if (len(playoffs) != count or any(g.phase != "R" for g in regular)
            or any(g.phase != "P" for g in playoffs)
            or (regular[0].day, regular[-1].day, playoffs[0].day, playoffs[-1].day)
            != (start, end, playoffs_start, through)):
        raise ValueError(f"Invalid {key} phase coverage or date range")
    if len({(g.day, team) for g in games for team in (g.home, g.away)}) != 2 * len(games):
        raise ValueError("Duplicate team date")
    expected = dict.fromkeys(TEAMS, 41)
    if Counter(g.home for g in regular) != expected or Counter(g.away for g in regular) != expected:
        raise ValueError("Expected 41 home and 41 away games per team")
    validate_playoffs(playoffs)
    return {"id": key, "through": through, "games": games}


def archive_bytes(raw: bytes) -> bytes:
    if len(raw) != SIZE or hashlib.sha256(raw).hexdigest() != SOURCE["sha256"]:
        raise ValueError("Wrong archive size or SHA-256")
    reader = csv.reader(io.StringIO(raw.decode("utf-8"), newline=""), strict=True)
    if next(reader, None) != HEADER:
        raise ValueError("Unexpected IRW columns")
    selected: dict[str, list[Game]] = {ending: [] for ending in SEASONS}
    rows = 0
    for row in reader:
        rows += 1
        if len(row) != len(HEADER):
            raise ValueError(f"Malformed IRW row {rows}")
        if row[6] in selected:
            selected[row[6]].append(parse_game(row))
    if rows != ROWS:
        raise ValueError("Unexpected IRW row count")
    archive = {
        "schemaVersion": 1, "kind": "observed-results", "source": SOURCE, "teams": TEAMS,
        "seasons": [season(year, games) for year, games in selected.items()],
    }
    return (json.dumps(archive, separators=(",", ":"), allow_nan=False) + "\n").encode()


def export(source: Path, check: bool) -> None:
    target = ROOT / "web/public/data/archive.json"
    if target.resolve() != target or target.is_symlink() or source.resolve() == target:
        raise ValueError("Unsafe output path or input collision")
    if target.exists() and (not target.is_file() or target.stat().st_nlink != 1):
        raise ValueError("Expected a regular output file with no other links")
    if source.is_symlink() or not source.is_file() or source.stat().st_size != SIZE:
        raise ValueError("Expected the pinned regular CSV file and size")
    payload = archive_bytes(source.read_bytes())
    if target.is_file() and target.stat().st_size == len(payload) and target.read_bytes() == payload:
        return
    if check:
        raise ValueError("Public archive differs from the pinned export")
    target.write_bytes(payload)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", required=True, type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    try:
        export(args.source, args.check)
    except (OSError, ValueError, csv.Error, RuntimeError) as exc:
        parser.error(str(exc))
    print("Verified observed archive." if args.check else "Exported observed archive.")


if __name__ == "__main__":
    main()
