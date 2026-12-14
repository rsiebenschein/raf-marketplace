# Connect the website's Worker to GitHub (Workers Builds, git mode)

In git mode (`DEPLOY_MODE=git`) Claude saves each change to GitHub, and Cloudflare builds the website from there: a push to the **draft** branch makes a draft with its own link, and publishing moves the **main** branch, which Cloudflare builds and puts live. For that, the website's Worker on Cloudflare has to be connected to the GitHub repository once.

Checked against Cloudflare docs "Builds", "Git integration: GitHub", "Build configuration", "Build branches" and "Troubleshooting builds" on 2026-12-13, and tried on the test account the same day. Cloudflare changes its dashboard often (in 2026-12 the deployments menu no longer matched the docs, and neither did the Builds settings), so **before every click in the dashboard, ask for a screenshot** and match the names to what the owner sees.

**Git mode is not verified end to end yet (D68).** On the test account the connection never completed: see "Known problem" below. Recommend direct mode (`DEPLOY_MODE=direct`) unless the developer asks for git mode.

## Before you start

- `check_setup` shows `github.repo` and `cloudflare.token` as OK. In git mode the Cloudflare token must be a **user** token with the Builds permission (guide `cloudflare-token`, section "Git mode").
- The Worker exists. If `cloudflare.builds` says it doesn't, Claude runs `setup_wizard` with step `create-worker`. It puts a short "being prepared" page at the live address until the first publish.
- The website's files are on GitHub (Claude pushes them with every change).

## Step 1: open the Worker's build settings

1. Sign in at https://dash.cloudflare.com and select the account.
2. Go to **Workers & Pages** (in the left sidebar).
3. Select the website's Worker (its name is `CLOUDFLARE_WORKER_NAME` in the settings file).
4. Select the **Settings** tab, then **Builds**.
5. Select **Connect**. (Dashboard as seen on 2026-12-13: there is no **Connect** button; the **Git repository** row shows **GitHub**, **GitLab** and **Origin** buttons instead. **API token for external CI/CD** → **Create token** below it is for GitHub Actions and is not needed here.)

## Step 2: let Cloudflare see the repository (first time only)

Cloudflare uses the "Cloudflare Workers & Pages" app on GitHub. It has to be **authorized** (once per person) and **installed** on the GitHub account that owns the repository.

1. In the connect form, under **Git account**, choose GitHub. If GitHub asks, select **Authorize Cloudflare Workers and Pages**.
2. If the owner's GitHub account isn't in the list, select **Add GitHub account**. GitHub opens:
   1. Choose the account that owns the website's repository.
   2. Under **Repository access**, select **Only select repositories**, then pick the website's repository (`GITHUB_REPO` in the settings file). Only that one.
   3. Select **Install & Authorize** (or **Install**), then confirm with the GitHub password or passkey if asked.
3. Back in Cloudflare, choose that account under **Git account**.

## Step 3: fill in the build settings

| Field | Value |
|-------|-------|
| **Git repository** | The website's repository (`GITHUB_REPO`) |
| **Git branch** (production branch) | `main` (or `GITHUB_PRODUCTION_BRANCH` if the settings file says otherwise) |
| **Build command** | `npm run build` |
| **Deploy command** | leave the default, `npx wrangler deploy` |
| **Preview command** (if shown) | leave the default, `npx wrangler preview` |
| **Root directory** | leave empty |
| **API token** | leave the default (Cloudflare creates one for the builds) |
| **Build variables** | none |

Select **Connect** (or **Save**). Cloudflare starts a first build of `main`.

## Step 4: switch on draft builds

1. Still under **Settings**, open **Build** → **Branch control**.
2. Check that **Git branch** shows `main` (or the production branch above).
3. Make sure **Enable Preview Builds** is checked. Without it, the draft branch makes no draft.
4. If a banner **Set up Worker Previews** is shown: select **Set up**, then **Switch to Worker Previews**. (Only Workers connected before Worker Previews existed show it.)

## Known problem: "Connect GitHub account" comes back every time (2026-12-13)

On the test account, both **Settings** → **Builds** → **GitHub** and **Workers & Pages** → **Create application** → **GitHub** returned to **Connect GitHub account** after GitHub's **Install & Authorize** page (which redirects to `dash.cloudflare.com/pages/installations/github`). Installing the app straight from GitHub (github.com/apps/cloudflare-workers-and-pages) doesn't link it to the Cloudflare account, and uninstalling it, revoking it under **Authorized GitHub Apps** and starting again from Cloudflare didn't help either. Cloudflare's troubleshooting page has no fix beyond reinstalling. If the owner hits this loop: stop, switch the site to direct mode (`DEPLOY_MODE=direct` in the settings file; nothing else changes), and tell the developer.

## If something goes wrong

- A build fails with "The name in your Wrangler configuration file … must match the name of your Worker": the Worker's name and the `name` in the website's `wrangler.jsonc` differ. Tell Claude; it fixes `CLOUDFLARE_WORKER_NAME` or the file.
- `cloudflare.builds` says the Worker is connected to another repository: under **Settings** → **Builds**, select **Disconnect**, then connect again (Step 1).
- In **direct** mode `cloudflare.builds` warns that the Worker is connected to GitHub: then every change saved to GitHub would go live at once. Under **Settings** → **Builds**, select **Disconnect**, or switch the website to git mode.

## Verify

`setup_wizard` with step `verify-workers-builds` (or `check_setup`) shows `cloudflare.builds` as OK: Cloudflare builds the website from the repository, `main` goes live and the draft branch makes drafts.

## Then

Run `check_setup` again.
