# Data sources and provenance

## Two-season observed archive

FiveThirtyEight, [NHL Elo game file (nhl_elo.csv)](https://github.com/fivethirtyeight/data/blob/master/nhl-forecasts/README.md), Internet Archive capture dated March 6, 2025 according to the [Item Response Warehouse table](https://itemresponsewarehouse.org/tables/fivethirtyeight_nhl_1917_2023/). The table and [original data project](https://github.com/fivethirtyeight/data#readme) specify [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). No endorsement is implied.

The input is the [public CSV for irw_competitions v7.4](https://redivis.com/api/v1/tables/datapages.irw_competitions%3Av7_4.fivethirtyeight_nhl_1917_2023/rows?format=csv). The [versioned source table](https://stanford.redivis.com/datasets/cmd7-7vaxr1d2k/tables/yypx-ftmawt4qt?v=7.4) lists identifier `10.57761/c54f-m505`. The catalog can advance to a later version. This adapter requires the exact v7.4 bytes already reviewed. The 66,118-row source was retrieved at 2026-12-26T01:41:43Z. Its 5,424,182 bytes have SHA-256 `dbcf5ea3c8e4b0c9dfa0d5c838e0f0fee988961e912cd6afbce30f5a1a1ea05f`. This is a capture timestamp, with no claim about when any individual result appeared.

Use Python 3.11 and a private local copy of that file. The offline adapter performs no network calls.

```bash
export NHL_ARCHIVE=/absolute/private/path/to/source.csv
python scripts/export_archive.py --source "$NHL_ARCHIVE" --check
PYTHONPATH=src python -m unittest discover -s tests -p test_archive.py -v
```

Omitting `--check` writes only `web/public/data/archive.json`. Review any proposed update independently. The web loader and build require the snapshot digest in `web/src/archive/archive-lock.json`. A hash match establishes byte identity. It cannot establish the truth, timeliness or authorization of arbitrary replacement data.

### Transformations and boundaries

- Item Response Warehouse converted the game file to a two-team outcome table. This project formats selected results as compact JSON and derives local keys and descriptive totals.
- Select only ending years 2018 and 2019. Map those to season IDs 20172018 and 20182019. Each row is a completed game with a consistent final winner. Validate phases, endpoints, 41 home and 41 away games per team, unique team dates and 15 properly clinched series. Regular games and playoffs stay separate. Counts match [NHL totals](https://records.nhl.com/history/attendance). The source omits official status and IDs. There is no full official event-by-event reconciliation.
- Decode the integer date as a UTC calendar label. These labels preserve played dates without inferring puck-drop instants. The source-local key uses version, season, phase, date and the designated visitor and home codes. A code refers to a particular historical team name within the two seasons. This key cannot follow schedule changes and must never be passed off as a league ID.
- The compact row order is date, phase (R or P), away, home, away goals, home goals, decision and source neutral flag. A is the designated home side even when the source homefield is blank. A missing neutral flag cannot prove use of an ordinary home arena.
- Preserve the final winner and bonus goal in team totals. Remove the single shootout bonus when comparing on-ice goals. Overtime goals count. Playoffs forbid shootouts. Meeting histories and comparisons end at the selected game, including its outcome. They are descriptive figures. There is no goal, shot, penalty, player or zone feed.
- No separate arena, player, coaching, injury, live schedule or shot data is included. The source provides game dates without verified start times.

## Offline evaluator fixture

`data/synthetic_teams.csv` is an artificial schema fixture. Teams, outcomes and nominal IDs were created for tests. It contains no observed NHL results or third-party dataset rows. `data/synthetic-manifest.json` binds those bytes and explicitly identifies their synthetic origin.

## Optional external input contract

The adapter targets the all-team game-level CSV linked from [MoneyPuck's data page](https://moneypuck.com/data.htm). Required columns are:

```text
gameId, season, gameDate, playerTeam, opposingTeam,
home_or_away, situation, goalsFor, goalsAgainst
```

These are a provisional contract tested with synthetic fixtures. A current actual source file has not been validated for this repository. Do not infer compatible schema, winner semantics, complete coverage or provenance from a successful synthetic test.

For each selected `situation=all` game, the importer requires a home and away row whose identities and reciprocal scores agree. Stable IDs encode the declared season and supported game type. Missing or conflicting pairs fail rather than being deduplicated or renumbered. Source dates are calendar dates, not verified start/result-availability timestamps.

## Before using an actual file

1. Confirm the provider's current terms permit the intended use and any redistribution. MoneyPuck requires clear attribution for permitted noncommercial use and restricts unapproved scraping. No MoneyPuck dataset license or downloader is provided.
2. Preserve the lawfully acquired original bytes, source URL and actual timezone-aware retrieval time. Calculate SHA-256 from that file; do not substitute a hash of reformatted or manually copied content.
3. Create a manifest identifying `historical-moneypuck-download`, the listed download URL, terms URL, noncommercial use, actual retrieval time and raw-byte hash. The program checks those fields and bytes; it cannot authenticate a declared provider origin.
4. Inspect actual headers, paired identities, score/shootout semantics, date ranges, duplicates, season counts and exclusions. Reconcile to an authoritative schedule before claiming complete coverage. Do not guess missing winners.
5. Predeclare evaluation dates and settings. Run to a new output directory and review the coverage report before interpreting metrics. Keep MoneyPuck inputs and generated evaluations outside version control.

Every report based on actual MoneyPuck input includes MoneyPuck.com credit. Provider conditions still apply independently of any future code license.
