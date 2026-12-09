# Deploy with GitHub Pages

## Enable the workflow source

1. Open **Settings → Pages** for the repository. Under **Build and deployment → Source**, select **GitHub Actions**. The repository must be eligible for Pages and have Actions enabled.
2. Check **Settings → Environments → github-pages**. GitHub can create it during the first deployment. If you manage environment protection rules, allow deployments from the configured default branch and satisfy any required approvals.
3. Push to the configured default branch, or open **Actions → Deploy GitHub Pages → Run workflow**, choose the default branch, and run it.

GitHub's trigger filter accepts branch pushes, then the build job compares the event ref with the repository's current configured default branch. Other branch pushes and manual runs selected on other branches skip build and deploy. Tag pushes do not trigger deployment. The independent validation workflow checks pushes and pull requests. The workflow file supplies the automation. The publishing source and environment settings are managed per repository.

## What gets published

The build runs both validation suites, then stages `index.html`, `styles.css`, `app.js`, `.nojekyll`, `js/`, and `vendor/` into `dist-pages/`. The application is static and has no framework build step: the browser loads the vendored Three.js module through the import map in `index.html`, then imports the theatrical modules from `js/`. Omitting either directory would produce a page that loads its shell but cannot open the stage.

Use site-relative asset references such as `./styles.css` and `./js/brain.js` because project Pages sites can be served below a repository path. Keep Git metadata, source tooling, tests, local configuration, quality scratch data, and anything private out of the artifact. The staging step is the authoritative allowlist; `quality/` reports and local verification tooling are not published.

If the project later gains a build step, run it before staging and upload the static export directory with `index.html` at its root. Pages serves static output. An application requiring a server needs a separate host for the server component.

## Diagnose a failed or skipped run

- **Jobs skipped** — Confirm the event selected the repository's configured default branch and that the workflow exists there.
- **Configure Pages fails** — Confirm Pages is available and enabled and its source is **GitHub Actions**. Confirm repository policy permits the official Pages actions.
- **Deploy cannot get authorization** — Check the deploy job's `pages: write` and `id-token: write` permissions. Check environment branch rules and any pending approval. The repository-wide token default can stay read-only.
- **Deployment succeeds but the site or assets return 404** — Inspect the deployment URL, the artifact's root `index.html`, filename case, and asset paths at the repository subpath. Verify the action uploaded the intended output directory. In particular, confirm that `js/` and `vendor/three.module.js` are present; the current staging step copies both recursively.
- **The page opens but the stage does not** — Check the browser console for module-loading errors and confirm the import map points to `./vendor/three.module.js`. A shell without `js/` or `vendor/` is not a valid artifact for this project.

## Verify the live site

Open the successful run, match its commit to the intended release, and check both jobs. Follow the deployment URL displayed under the `github-pages` environment. Load the page and its CSS and JavaScript, exercise the checklist on the live site, and repeat the affected behavior at narrow and wide viewport widths. Record the commit, run link, live URL and results in [EVIDENCE.md](../EVIDENCE.md). Update the live URL in [PROJECT_STATE.md](../PROJECT_STATE.md).

[GitHub Pages publishing source documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
