# Cloudflare account, Account ID and workers.dev address

The website is hosted on Cloudflare (Workers static assets). It's free for a site like this, with no credit card needed and no domain needed to start: drafts and the site appear at an address ending in `workers.dev`.

Checked against Cloudflare docs "Create account", "Two-factor authentication", "Find account and zone IDs" and "workers.dev" on 2026-12-13, and the developer's own walkthrough (doc 10). Dashboard labels are as of 2026-12; Cloudflare is rolling out a new **Settings** view, so names can differ slightly.

## 1. Create the account (skip if there is one)

1. Go to https://dash.cloudflare.com/sign-up.
2. Enter **Email** and **Password**, then select **Create Account**.
3. Open the email Cloudflare sends and verify the address.

## 2. Turn on two-step sign-in (recommended)

1. In the dashboard, open the **My Profile** dropdown (profile icon, top right) and select **My Profile**.
2. Select **Authentication**.
3. Select **Add** next to **Mobile App Authentication** (an authenticator app) and follow the steps. Save the backup codes somewhere safe.

## 3. Copy the Account ID

1. Open the dashboard at **Account home**.
2. Select **Search** (or press Command+K on a Mac, Ctrl+K on Windows).
3. Type `Copy account ID` and select the result: the ID is copied.
   (Alternative: go to **Workers & Pages** and find it in the **Account Details** section.)
4. In the settings file (`setup_wizard` step `open-env`), paste it after `CLOUDFLARE_ACCOUNT_ID=` and save. The Account ID isn't secret.

## 4. The workers.dev address (subdomain)

Each account has one name for its `workers.dev` addresses: a site appears at `<site>.<name>.workers.dev`. A brand-new account may not have one yet.

- **Easiest:** once the Cloudflare access key works (`cloudflare-token.md`), ask the owner for a short name (lowercase letters, numbers, dashes, e.g. `jane-doe`), and Claude runs `setup_wizard` with step `register-subdomain` and that name.
- **In the dashboard:** go to **Workers & Pages**. On a first visit Cloudflare may ask for the name; otherwise select **Change** next to **Your subdomain**.

The very first visit to a new address can fail for a minute or two while its security certificate is issued.

## Verify

`setup_wizard` with step `verify-cloudflare` (or `check_setup`) shows `cloudflare.account` and `cloudflare.subdomain` as OK.

## Then

Run `check_setup` again.
