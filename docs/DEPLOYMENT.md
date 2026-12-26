# Static hosting with GitHub Pages

[Blue Line on GitHub Pages](https://roni-altshuler.github.io/nhl_predictor/) serves 2,713 historical NHL results from 2017–18 and 2018–19, including the playoffs. The static site has no live feed or forecasting model. The artificial fixture stays in the development test harness.

The [first release](https://github.com/roni-altshuler/nhl_predictor/actions/runs/51980898703) published commit [`99fce75`](https://github.com/roni-altshuler/nhl_predictor/commit/99fce750a29091db3892833862f59f77a4e7c03b). Check [version.json](https://roni-altshuler.github.io/nhl_predictor/version.json) for the deployed commit and archive digest. Documentation-only changes can advance `main` without changing the published build.

Before any approval, review [source rights](LICENSING.md), the archive digest and attribution, exact candidate commit, quota headroom and rollback. Retain the prior approved artifact or plan to withdraw the site if this would be the first deployment. Preserve the existing opt-in and environment protections. The following steps are conditional on separate release approval.

## Administrator steps for an approved release

1. Open [repository Settings → Pages](https://github.com/roni-altshuler/nhl_predictor/settings/pages). Under **Build and deployment**, verify that **GitHub Actions** is the source. Keep the default project site.
2. In [Settings → Secrets and variables → Actions → Variables](https://github.com/roni-altshuler/nhl_predictor/settings/variables/actions), verify that the existing nonsecret repository variable `NHL_PAGES_ENABLED` is exactly `true`.
3. Confirm that `main` points to the approved commit. In **Actions → Prototype checks → Run workflow**, select `main` and check **Publish the verified main build to GitHub Pages** (`deploy_pages`) for this release. Leave it unchecked for a checks-only run. Preserve all existing `github-pages` environment approvals.
4. Inspect the **Deploy GitHub Pages** job. Confirm its `page_url` matches the public archive above, then complete the visitor checks below against the approved commit.

The current connector cannot enable repository Pages settings or edit repository variables. An administrator must perform these steps through normal supported GitHub settings. Do not broaden global workflow permissions, add a PAT, auto-enable Pages with an elevated token, or retry a denied operation through another route. If an organization policy or environment rule blocks deployment, preserve it and report the exact blocker.

## Build, checks and permissions

`.github/workflows/ci.yml` retains the full Python suite and runs the web suite at both `/` and `/nhl_predictor/`. Each target uses the same lockfile and runs lint, strict types, unit tests, production build and the complete responsive browser campaign. The default root build remains suitable for other static hosts.

Pushes and pull requests run the checks only. Even a merge to `main` cannot upload a Pages artifact or deploy it. A release requires `workflow_dispatch` on `refs/heads/main`, the boolean `deploy_pages` input set to `true` for that run, and the repository variable `NHL_PAGES_ENABLED` set to `true`.

Only the Pages build uploads `web/dist` after its browser checks pass. Deployment waits for Python and both web targets to pass and honors the existing environment approvals. It uses the tested artifact from that run without rebuilding or checking out other source.

The first release succeeded with a [Node.js 20 deprecation warning](https://github.blog/changelog/2025-09-19-deprecation-of-node-20-on-github-actions-runners/). GitHub ran `actions/upload-artifact`, `actions/configure-pages` and `actions/deploy-pages` on Node.js 24. Review these actions in a separate, controlled upgrade.

The default token permission remains `contents: read`. Only the deploy job receives `pages: write` and `id-token: write`, as required by GitHub's official deployment action. It uses the `github-pages` environment, serial deployment concurrency and the built-in workflow token. `configure-pages` has `enablement: false`; it reads the administrator-enabled setup and cannot bootstrap access. Artifacts expire after one day.

An absent or disabled repository variable prevents publication. GitHub Actions compares strings case-insensitively, so a shell check rejects case variants of `refs/heads/main` or `true` before upload. Disabling the variable leaves any published site in place. The workflow does not change repository settings.

## Reproduce the project-path build locally

Use the documented Node 24/Python 3.11 setup and locked dependencies. In addition to all checks in [CONTRIBUTING.md](../CONTRIBUTING.md):

```bash
APP_BASE_PATH=/nhl_predictor/ npm --prefix web run build
QA_BASE_PATH=/nhl_predictor/ npm --prefix web run test:browser
```

For an explicit build identity, set `APP_COMMIT` to the full source SHA during the build. CI uses its checked-out commit. The `version.json` file records that identity and the configured base path; the footer carries the same commit.

Browser QA checks the static results build and its dataset fingerprint. It also runs the artificial fixture in a separate local development harness. The site uses hash routes. A public release must not contain `data/demo.json`, the fixture page or synthetic scores.

## Required visitor verification after every release

1. Use the deployed output URL. In a fresh signed-out browser check desktop and mobile, the direct URL, the actual build SHA in the footer and `version.json`, the base path, both season IDs and `archiveSha256` against the reviewed archive lock. Check the served bytes. Reject redirects to unrelated sites, 404s, login walls, generic fallback HTML and stale builds.
2. Verify results at both season endpoints, team filters and records, date boundaries, game permalinks, earlier-only meeting summaries, OT/SO settlement, neutral flags, data limitations, source and license links and the absence of synthetic or forecast data. Check console errors and asset paths. Run simulated corrupt/missing input scenarios locally only. The read-only archive browser checks support `QA_BASE_URL` with the site URL including its trailing slash, `QA_BASE_PATH` and the approved full `APP_COMMIT` using `npm --prefix web run test:archive`.
3. After the deployed site is verified, make narrowly reviewed link corrections to GitHub About → Website, README and any existing portfolio listing. Avoid redeploying an unchanged site for metadata changes. Recheck the complete signed-out visitor journey from the portfolio if listed to GitHub, then separately from About and the README to the same canonical site. Verify advertised features on the target release. Record both URLs, effective redirects, status, release and data identities, device widths, observed outcomes and any limitations.
4. A release remains incomplete until that journey works. If verification fails, avoid claiming completion. Escalate the exact mismatch for correction or an authorized rollback. Do not dispatch new workflows to repair metadata.

## References

- [GitHub Pages custom workflow requirements](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)
- [Vite project-site base-path guidance](https://vite.dev/guide/static-deploy#github-pages)
- [GitHub's Pages deployment action](https://github.com/actions/deploy-pages)
