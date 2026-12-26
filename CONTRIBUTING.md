# Contributing

This is an early historical-analysis prototype with no established actual NHL benchmark. Keep that distinction visible in code, reports and documentation.

## Local checks

Use Python 3.11 and a virtual environment. Install the optional pinned tools with `python -m pip install -r requirements-dev.txt`, then run:

```bash
PYTHONPATH=src python -m unittest discover -s tests -v
python -m ruff check src tests scripts
python -m mypy --strict src tests scripts
python -m compileall -q src tests scripts
python scripts/verify_demo.py
```

All applicable checks must pass on the final tree before committing or pushing. CI repeats them. The React interface also requires Node.js 24 and the locked dependencies: run `npm --prefix web ci`, then its `lint`, `typecheck`, `test` and `build` scripts. Run `python scripts/export_web_demo.py --check`. Install the pinned Playwright browser with `cd web && npx playwright install chromium`, then run `npm run test:browser`. Also repeat the production build and full browser campaign with `APP_BASE_PATH=/nhl_predictor/` for build and `QA_BASE_PATH=/nhl_predictor/` for QA; see [deployment documentation](docs/DEPLOYMENT.md). Browser QA supplements CLI/data validation. After every deployment verify the live version, navigation, controls, data, loading/empty/error states, responsive layouts and browser errors; a successful build or deployment badge alone is insufficient.

## Pull requests

Explain the problem, resulting behavior, scope and validation. Add meaningful regressions for changed identity, temporal, scoring or error behavior. Keep patches bounded and avoid implementation-mirroring tests. Preserve existing inputs and prior results. Use a draft PR while review or checks remain pending.

No new data source is supported until its rights, actual schema, identities, completeness and timing are verified. Never use post-game fields as pre-game features, silently repair conflicting rows, fabricate timestamps/outcomes, or label retrospective replay as published forecast accuracy.

## Publication hygiene

Keep raw provider files, private evaluations, notebooks with private output, credentials, `.env` files, transfer links, tokens, caches or generated builds/results out of Git. The only permitted observed dataset is the [attributed two-season derivative](docs/DATA_SOURCES.md) at `web/public/data/archive.json`, pinned by its digest. Check the staged file list and diff before each commit and push. A future license choice requires an explicit maintainer decision; do not assume one from public visibility.
