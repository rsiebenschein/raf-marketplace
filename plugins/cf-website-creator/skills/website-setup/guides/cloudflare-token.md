# Cloudflare access key (API token)

In direct mode this computer uploads drafts and publishes the website itself, so it needs a Cloudflare API token. Make the narrowest one: **Workers Scripts: Edit** on this one account, nothing else. If it ever leaked, it could change the website but not the domain, DNS or billing, and it can be deleted at any time.

Checked against Cloudflare docs "Create API token", "Account API tokens" and "API token permissions" on 2026-12-13, and doc 10 (verified on the test account). Dashboard labels are as of 2026-12; Cloudflare is rolling out a new **Settings** view, and both paths are given.

## Option A: an Account API token (recommended)

It belongs to the account rather than a person, so it keeps working if people change. The account owner (Super Administrator) can create it.

1. Sign in at https://dash.cloudflare.com and select the account.
2. Go to **Manage account** → **Account API tokens**. (New **Settings** view: **Manage account** → **Settings**, or the profile icon → **Settings**, then under **Account settings** select **Account API tokens**.)
3. Select **Create token**.
4. Keep the suggested name or type one, e.g. `Website uploads`.
5. Under **Permission policies**, select **Start from scratch**.
6. Choose the scope **Entire Account**.
7. Find the permission **Workers Scripts** and set it to **Edit**. Add nothing else (the "Edit Cloudflare Workers" template grants much more than needed).
8. Leave **Token expiration** and **Client IP address filtering** as they are (home internet addresses change).
9. Select **Review token**, check the summary shows only Workers Scripts Edit, then select **Create token**.
10. The token (it starts with `cfat_`) is shown **only once**: copy it.

## Option B: a user API token

1. Go to **My Profile** → **API Tokens**. (New **Settings** view: profile icon → **Settings** → **User settings** → **API credentials** → **API tokens**.)
2. Select **Create token**, then **Start from scratch**, then **Start with an Account policy**.
3. Select **Include** and choose this account (not "All accounts").
4. Add the permission **Workers Scripts** with **Edit**. Nothing else.
5. Select **Continue to summary**, then **Create token**.
6. The token (it starts with `cfut_`) is shown **only once**: copy it.

## Put it in the settings file

1. Claude runs `setup_wizard` with step `open-env`; the settings file opens in TextEdit (Mac) or Notepad (Windows).
2. On the line `CLOUDFLARE_API_TOKEN=`, paste the token right after the `=` (no spaces).
3. Save (Command+S / Ctrl+S) and tell Claude it's done.

**Never paste the token into the chat.** If that happened: on the same tokens page, find that token in the list and delete it, then create a new one.

## Verify

`setup_wizard` with step `verify-cloudflare` (or `check_setup`) shows `cloudflare.token` as OK. Both kinds of token are accepted: the check tries the user-token test first, then the account-token test, because each rejects the other kind.

## Then

Run `check_setup` again.
