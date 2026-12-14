# 10 — Cloudflare Test Account Setup (developer walkthrough)

About 15 minutes. It's free, with no credit card needed for Workers. Dashboard labels change over time; the steps below were checked against Cloudflare docs on 2026-12-12.

> **Dashboard UI as seen 2026-12-13:** the sidebar groups products under *Build → Compute → Workers & Pages*. Tokens are under *Manage account → API Credentials → API Tokens*, and the token form lists **Policies** (use *Start from scratch / Custom*, then add `Account · Workers Scripts · Edit`). No domain is needed: ignore *Domains → Add domain*. If the workers.dev subdomain prompt doesn't appear, the subdomain can be registered through the API (`PUT /accounts/:account_id/workers/subdomain`) with the same token.

> **Status 2026-12-13:** done. Test account has subdomain `raf-test` (registered via API), Worker `cf-smoke`; verified upload → draft URL → promote → rollback via dashboard, wrangler 4.173.1 and the REST API. Credentials: `~/.cf-website-creator/sites/cf-smoke.env`. The M5 live test (`RUN_CF_TESTS=1`) also creates and deletes a throwaway Worker `cfwc-live-test` in this account on every run.

## A. Account (needed for both modes)

1. Sign up at `dash.cloudflare.com/sign-up` with a test email (a `you+cftest@gmail.com` alias works).
2. Turn on **2FA**: My Profile → Authentication.
3. Copy the **Account ID**: Account home → the account's menu → Copy account ID (it's also in the URL: `dash.cloudflare.com/<account-id>/...`).
4. Choose a **workers.dev subdomain**: Workers & Pages → first visit prompts for it (or Settings → Subdomain). Example: `raf-test`. Sites will appear at `<worker-name>.raf-test.workers.dev`. The first request can return 523 for a minute; that's expected.

## B. API token for direct mode

Use the narrowest token: **Workers Scripts: Edit**, on this account only.

1. Manage Account → **Account API Tokens** → Create Token. An account-owned token keeps working if a person leaves the account. Alternatively use My Profile → API Tokens for a user token.
2. Custom token → Permissions: `Account` · `Workers Scripts` · `Edit`. No zone permissions are needed while we use workers.dev.
3. (Optional) Client IP filtering is skipped, since home IPs change.
4. Create, then copy the token **once** straight into `~/.cf-website-creator/sites/<id>.env` as `CLOUDFLARE_API_TOKEN`. Don't paste it into Claude.

Cloudflare also publishes template URLs that pre-fill this permission (Fundamentals → API token template URLs → "Workers scripts only").

> The broader "Edit Cloudflare Workers" template also grants KV, R2, routes and more. We don't need any of that.

## C. Smoke test (no MCP yet)

On a scratch folder, to prove the account works:

```bash
mkdir cf-smoke && cd cf-smoke && mkdir dist && echo '<h1>Hello</h1>' > dist/index.html
# static-assets-only Worker: no "main" entry needed
cat > wrangler.jsonc <<'JSON'
{
  "name": "cf-smoke",
  "compatibility_date": "2026-12-12",
  "assets": { "directory": "./dist" },
  "workers_dev": true,
  "preview_urls": true
}
JSON
export CLOUDFLARE_ACCOUNT_ID=...   CLOUDFLARE_API_TOKEN=...
npx wrangler deploy                      # live at https://cf-smoke.<sub>.workers.dev
echo '<h1>Hello v2</h1>' > dist/index.html
npx wrangler versions upload             # prints a Version URL: draft, live site unchanged
npx wrangler versions list               # see both versions
npx wrangler versions deploy             # pick v2 → live
npx wrangler rollback                    # back to v1
```

If the Version URL is missing: dashboard → Worker → Domains → Worker URL → turn on **Preview**, or redeploy with `preview_urls: true`.

Then try the dashboard path: Workers & Pages → `cf-smoke` → Deployments → pick a version → Deploy. This is the "the owner publishes herself" path.

## D. Git mode (M6)

1. Create a **private** GitHub repo, e.g. `jane-doe-site` (it can be empty; the MCP pushes the first commit).
2. Fine-grained PAT: Repository access → only that repo; Permissions → **Contents: Read and write** (build results come from Cloudflare, D66). Put it in the site's `.env` as `GITHUB_TOKEN`.
3. Cloudflare **user** token (My Profile → API Tokens) with Workers Scripts: Edit + Workers Builds Configuration (Workers CI): Read, as `CLOUDFLARE_API_TOKEN` (D66).
4. The Worker must exist before it can be connected: `setup_wizard` step `create-worker`.
5. Install the Cloudflare GitHub App and connect: Workers & Pages → the Worker → Settings → Builds → **Connect** → GitHub → only that repo (guide `workers-builds`).
6. Build settings:

| Setting | Value |
|---------|-------|
| Production branch | `main` |
| Build command | `npm run build` (Workers Builds installs dependencies from the lockfile itself) |
| Deploy command | `npx wrangler deploy` (default) |
| Builds for non-production branches / Previews | **On** (default command `npx wrangler preview` → Preview URL per branch) |

7. Push to `draft` → a Preview URL appears under the Worker's Previews and on the GitHub commit's checks. Push or merge to `main` → live.

`check_setup` verifies the connection through the Builds API (`cloudflare.builds`, D67). For the live test, put these settings in `~/.cf-website-creator/sites/cf-git-smoke.env` (11, M6 notes).

## E. Later: The owner's real account

Repeat A + B (+ D) in an account she owns, with you added as a member (Manage Account → Members). Create her `.env`, then `upload_draft` → `publish`. Attach the domain afterwards: Worker → Settings → Domains & Routes → Add → Custom domain.
