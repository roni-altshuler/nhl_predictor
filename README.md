<img src="docs/assets/blue-line.png" width="80" height="80" alt="Blue Line logo featuring a hockey puck and a branching network inside a rink arc">

# NHL Predictor

Blue Line is an independent **NHL results archive**. Browse 2,713 completed games from 2017–18 and 2018–19, including the playoffs. Follow a team's record through a date, open a game and compare the two teams through that meeting.

**Historical results only.** There is no live service, current schedule or published pregame forecast record. The earlier synthetic evaluator is isolated in the test harness. No artificial examples ship in the static site.

| Season | Regular games | Playoff games | Last game |
| --- | ---: | ---: | --- |
| 2017–18 | 1,271 | 84 | June 7, 2018 |
| 2018–19 | 1,271 | 87 | June 12, 2019 |

Both seasons cover 31 teams. Results are adapted from [FiveThirtyEight’s NHL Elo game file](https://github.com/fivethirtyeight/data/blob/master/nhl-forecasts/README.md) via [Item Response Warehouse](https://itemresponsewarehouse.org/tables/fivethirtyeight_nhl_1917_2023/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We filtered seasons, normalized dates and team codes, and computed historical totals. See [source, changes and rights](docs/DATA_SOURCES.md) and [licensing](docs/LICENSING.md).

The archive has game dates and final scores. It lacks verified start times, arenas, rosters, coaches, injury reports and shot locations.

## Explore the web app locally

No public deployment is verified. The configured Pages site and its version file returned HTTP 404 on December 26, 2026. Use Node.js 24 LTS for the local archive.

```bash
npm --prefix web ci
npm --prefix web run dev
# Open http://127.0.0.1:5173
```

- **Results** opens the 2019 Final. St. Louis won four games to three while Boston led 22–18 in goals. Select Game 2 to see only the first two meetings in that series. Use the season, phase, team and inclusive date filters, or save the game permalink.
- **Team records** counts all final winners, including overtime and shootouts. Choose a team to inspect its games. These are win totals without standings points or tiebreak rules.
- **Sources** explains the date limits and shows the source and snapshot fingerprints. Failed or altered downloads show an error and a retry option. There is no sample fallback.

For the public-data candidate, `web/public/data/archive.json` is a small, deterministic derivative of a versioned CSV. No raw file is required to run the app or its standard tests. To compare against an authorized local copy, follow the [offline verification instructions](docs/DATA_SOURCES.md).

```bash
npm --prefix web run build
npm --prefix web run preview
# Open http://127.0.0.1:4173
```

The production build uses static files. Its footer and `version.json` identify the commit or local preview. The version file also binds the results digest and seasons. Pushes and pull requests do not publish. The [manual release and live verification process](docs/DEPLOYMENT.md) requires specific approval, a matching artifact and a signed-out visitor check.

## Offline evaluator quick start for synthetic tests

Python **3.11** is the tested version. The Python evaluator and tests use the standard library; no API key, account, provider request, or model download is required for the included example.

```bash
git clone https://github.com/roni-altshuler/nhl_predictor.git
cd nhl_predictor
python3.11 -m venv .venv
source .venv/bin/activate

python src/nhl_prototype.py \
  --csv data/synthetic_teams.csv \
  --manifest data/synthetic-manifest.json \
  --holdout-start 2024-07-01 \
  --as-of 2025-07-01 \
  --output-dir outputs/synthetic-demo
```

The command writes `evaluation.json` and `predictions.csv`. The JSON report identifies the input as a synthetic fixture; the CSV contains per-game records. Their numbers demonstrate the software contract; **they are not NHL performance evidence**. Inputs and different prior results are protected from overwrite. An identical run may be repeated safely.

## How it works

```text
Local CSV + source manifest
            |
      Byte-hash check
            |
 Reciprocal game validation
            |
 Coverage and exclusions
            |
 Chronological daily batches
            |
 Past-state probabilities -> after-date state updates
            |
 Holdout scores + per-game records
```

The implementation is a single typed module in [`src/nhl_prototype.py`](src/nhl_prototype.py). It makes no network requests. A manifest identifies the data kind and binds the input bytes with SHA-256; the hash establishes byte identity, not provider authenticity or original publication timing.

For the provisional CSV contract, each game has exactly one home and one away `situation=all` row. Team identities, date, season and reciprocal scores must agree. Source IDs are preserved, including gaps. Conflicting or duplicate rows fail validation. Other situations are counted without becoming extra games.

Only resolved regular-season games with unequal mirrored goal totals are scored. Playoffs, preseason/other game types, future dates, blank scores and tied totals receive explicit exclusion counts. A shootout winner is never guessed from tied goal totals. This selected target must not be presented as accuracy across every NHL game.

## Evaluation protocol

- Elo starts unseen source team codes at 1500, with K=20 and scale=400. It has no home offset or offseason reset. Source code changes stay separate without a verified franchise mapping.
- The home-rate probability uses Beta(1,1) smoothing over eligible games from earlier provider dates. The constant 50/50 probability reference uses the same deterministic threshold rule as the other baselines: pick home at probability 0.5 or above.
- All probabilities on a date are computed before any result from that date updates state. Earlier completed holdout dates may update later state: this is an online chronological replay, with fixed parameters and no shuffled split or holdout tuning.
- Accuracy is a fraction with correct/total counts; Brier is binary mean squared probability error; log loss uses natural logarithms with clipping at `1e-15`. The Wilson accuracy interval is descriptive and does not account for team/date dependence.
- No eligible holdout or no warmup produces unavailable scored metrics, not a zero-accuracy claim. Per-game records expose phase, probabilities, outcomes and cold starts.

Historical replay does not establish that inputs were available before each real game. Original result-availability times and later source corrections are unknown. Coverage is observed-file coverage, not independently reconciled schedule completeness. See [`docs/EVALUATION.md`](docs/EVALUATION.md).

## Data sources and licensing

The bundled CSV contains artificial teams `AAA`, `BBB`, `CCC` and `DDD`, artificial outcomes, and identifiers shaped for the schema contract. It is not a provider download. Its 25 artificial game identities produce 20 eligible fixture games: 12 warmup, 8 holdout and 5 excluded cases. These are test counts only.

The optional adapter targets a team-game download listed on [MoneyPuck's data page](https://moneypuck.com/data.htm). MoneyPuck's published terms allow noncommercial use with clear MoneyPuck.com attribution and restrict unapproved scraping. No MoneyPuck data are distributed here. Review current provider terms before obtaining or using actual data.

**Compatibility with a current MoneyPuck file, its winner semantics, and its NHL coverage remain unverified.** The repository includes no downloader and makes no actual NHL benchmark claim. See [`docs/DATA_SOURCES.md`](docs/DATA_SOURCES.md) for the input contract and provenance requirements.

No project-wide reuse license has been assigned to this code or its synthetic fixtures. Public visibility does not establish an open-source license or a license to third-party data. Web runtime dependencies retain their MIT licenses, recorded in [`web/public/THIRD_PARTY_NOTICES.md`](web/public/THIRD_PARTY_NOTICES.md). Developer tools retain their upstream licenses; dependency directories and build output are not committed. See [`docs/LICENSING.md`](docs/LICENSING.md).

## Development and verification

After modifying the evaluator or original artificial fixture, regenerate its isolated test snapshot explicitly and inspect the diff. The exporter refuses external data or a changed fixture identity. Normal checks compare bytes without rewriting the input or snapshot.

```bash
python scripts/export_web_demo.py
python scripts/export_web_demo.py --check
npm --prefix web run lint
npm --prefix web run typecheck
npm --prefix web test
npm --prefix web run build
# First install the pinned Playwright browser for browser QA:
cd web
npx playwright install chromium
npm run test:browser
cd ..
```

Browser QA runs the observed archive on a temporary production preview. It checks entry, game and team views, cutoffs, keyboard navigation, responsive layouts, accessibility, version identity, altered or unavailable files and retry. The older synthetic interface runs separately on a local Vite test page at `tests/fixture.html`. The production build excludes this page and its fixture. Use `test:archive` or `test:fixtures` to run either set individually.

Screenshots and accessibility reports go to ignored `web/test-results/`. Set `PLAYWRIGHT_EXECUTABLE_PATH` only when deliberately using an installed Chromium. CI uses Playwright's pinned browser.

```bash
# Full standard-library test suite
PYTHONPATH=src python -m unittest discover -s tests -v

# Optional pinned development tools from PyPI
python -m pip install -r requirements-dev.txt
python -m ruff check src tests scripts
python -m mypy --strict src tests scripts

# Build a standalone standard-library zip application
python scripts/build.py

# Verify source and packaged commands produce identical fixture outputs
python scripts/verify_demo.py
```

The zip application is `dist/nhl-prototype.pyz` and accepts the same arguments as the source command. Generated outputs and build artifacts are ignored by Git. CI runs Python tests, lint, strict types, compilation and packaged-demo verification on Python 3.11, plus frontend tests, lint, strict types, production build, deterministic data check and responsive browser QA on Node.js 24 at both root and GitHub Pages project paths. A passing CI run validates the included code and fixtures; it does not validate an external data corpus or a live product.

Tests cover stable identities, conflicting rows, unavailable outcomes, future and same-day leakage, scoring formulas, provenance hashes, reproducible CLI output and preservation of prior results. See [CONTRIBUTING.md](CONTRIBUTING.md) for the review process.

## Repository layout

```text
src/nhl_prototype.py       Import, validation, replay, scoring and CLI
tests/test_prototype.py   Analytic, temporal, data-contract and CLI tests
data/                    Synthetic fixtures and input documentation
scripts/                 Build, verification and offline exporters
web/                     Historical archive, isolated fixture and browser tests
docs/                    Evaluation, data and licensing notes
.github/workflows/ci.yml  Python and web checks
```

## Contributing and security

Contributions should include a clear target, reproducible tests and honest coverage/provenance limits. Keep raw datasets, private evaluations and credentials outside Git. The two-season archive snapshot requires the documented attribution and a scoped review before release. New data adapters require explicit rights review and real schema validation before compatibility is claimed.

For security-sensitive reports, follow [SECURITY.md](SECURITY.md). There is no advertised dedicated confidential disclosure channel in this repository; never put secrets or private data in a public issue.
