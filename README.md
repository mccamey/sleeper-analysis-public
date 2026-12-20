# sleeper-analysis-public

The published, password-protected league site, served by GitHub Pages from the `gh-pages`
branch at <https://mccamey.github.io/sleeper-analysis-public/>. Every league page is
encrypted; the source code lives in a separate private repo.

## Automatic publishing

`.github/workflows/publish.yml` rebuilds the site every day at 12:00 UTC and force-pushes it
to `gh-pages` as a single commit. It runs here, not in the private repo, because Actions on
public repos are free, so a billing hold on private-repo minutes can't stop it. Run it by
hand any time from **Actions > Publish site > Run workflow**.

One-time setup, in this repo's **Settings > Secrets and variables > Actions > New repository
secret**:

| Secret | Value |
| --- | --- |
| `SOURCE_REPO` | `owner/name` of the private source repo |
| `SOURCE_TOKEN` | a fine-grained personal access token with access to **only** the source repo and **Contents: Read-only** |
| `SITE_PASSWORD` | the site password, the same one league mates type (16+ characters) |

The log is public, so the workflow hides every build command's output and masks the source
repo's name. If a step fails, the log names it; run that step locally to see the error.

Pages settings stay as they are: **Settings > Pages > Deploy from a branch**, `gh-pages`.
