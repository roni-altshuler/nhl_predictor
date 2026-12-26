# Licensing and redistribution boundaries

## Project code and synthetic fixtures

No project-wide license is currently specified for the code, documentation or synthetic fixtures. Public visibility should not be interpreted as an open-source reuse grant. Contact the maintainer about reuse and future licensing decisions. Third-party materials remain subject to their own terms.

The included implementation and tests were prepared for this prototype. The observed archive has its own attribution and license below. No raw CSV, provider code or private evaluation is included.

## Historical scores

The two-season derivative in `web/public/data/archive.json` is adapted from FiveThirtyEight’s [NHL Elo game file](https://github.com/fivethirtyeight/data/blob/master/nhl-forecasts/README.md), via [Item Response Warehouse v7.4](https://stanford.redivis.com/datasets/cmd7-7vaxr1d2k/tables/yypx-ftmawt4qt?v=7.4), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The site credits the provider, links the license and summarizes the [transformations](DATA_SOURCES.md). Preserve attribution and indicate changes when reusing it. The project-wide absence of a license does not narrow these rights.

The [NHL terms](https://www.nhl.com/info/terms-of-service) restrict unauthorized automated collection. There is no league API integration. The score archive grant does not cover automated roster, arena, lineup, shot, tracking or play-by-play ingestion. Verify rights, dated versions and attribution for each additional source before use. No approval or affiliation is implied.

## Optional MoneyPuck data

MoneyPuck publishes conditions for attributed noncommercial use on its [data page](https://moneypuck.com/data.htm), alongside restrictions on unapproved scraping and directions for other uses. This repository does not claim raw-data redistribution rights and includes no MoneyPuck observations. Check current terms directly before acquiring or using a dataset. Code visibility does not license data.

## Developer tools

The Python evaluator and its tests use the standard library. Optional developer requirements pin Ruff 0.8.6 and mypy 1.13.0, whose installed package metadata identifies MIT licenses. They are obtained separately from PyPI and are not redistributed as part of this repository. Their upstream licenses and those of their dependencies remain applicable.

## Web runtime

The web app uses React, React DOM, scheduler, TanStack React Query and TanStack Query Core, under their upstream MIT terms. The complete notices from the locked runtime packages are in [`web/public/THIRD_PARTY_NOTICES.md`](../web/public/THIRD_PARTY_NOTICES.md). These dependency rights permit their use and redistribution in a browser build; they do not assign a new project-wide license.

The UI uses original code, CSS, an original SVG rink/mark and system fonts. Team names identify historical participants. No team logos, player photos or third-party fonts are bundled.

Frontend development tools are installed from the official npm registry using the lockfile and retain their upstream licenses. Axe Core's MPL-2.0 development package is used for local/CI accessibility checks and is not imported into the application bundle. Playwright browsers and test output are not committed or deployed.

No trained model or third-party executable is bundled in the archive.
