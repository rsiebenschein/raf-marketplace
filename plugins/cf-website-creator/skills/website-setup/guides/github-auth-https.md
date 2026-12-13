# GitHub access key (fine-grained token) — the default

Every change to the website is saved to a private GitHub repository as an off-site backup. A **fine-grained personal access token** lets this computer do that for **one repository only**, with permission to read and save its files and nothing else.

Checked against GitHub docs "Managing your personal access tokens" (including "Pre-filling fine-grained personal access token details using URL parameters") on 2026-12-13. GitHub screen names are as of 2026-12.

Before starting: the repository must exist (`github-repo.md`), and the owner is signed in on github.com.

## Create the token

1. Open this link in the browser where the owner is signed in to GitHub. It fills in the name, description, a one-year expiry and the **Contents: Read and write** permission:
   https://github.com/settings/personal-access-tokens/new?name=Website+backup&description=Lets+Claude+save+website+changes&expires_in=366&contents=write
   (Without the link: click the profile picture (top right) → **Settings** → in the left sidebar **Developer settings** → under **Personal access tokens** click **Fine-grained tokens** → **Generate new token**.)
2. **Token name** and **Description** are filled in; change them if you like.
3. **Expiration**: 366 days is filled in. Add a calendar reminder: when it expires, `check_setup` reports that GitHub no longer accepts the key, and a new one is needed.
4. **Resource owner**: choose the account that owns the website repository.
5. **Repository access**: choose **Only select repositories**, then in the **Selected repositories** dropdown pick the website's repository (and only that one).
6. **Permissions**: under the repository permissions, **Contents** should show **Read and write** (from the link). **Metadata: Read-only** is added automatically. Nothing else is needed.
7. Click **Generate token**.
8. GitHub shows the token (it starts with `github_pat_`) **only once**. Click the copy button next to it.

Later, in git deploy mode (M6), the token will also need **Checks: Read-only** and **Commit statuses: Read-only**; the setup check will say so when that mode is used.

## Put it in the settings file

1. Claude runs `setup_wizard` with step `open-env`; the settings file opens in TextEdit (Mac) or Notepad (Windows).
2. On the line `GITHUB_TOKEN=`, paste the token right after the `=` (no spaces).
3. Check that `GITHUB_REPO=` holds the repository as `owner/name` and `GIT_AUTH=https`.
4. Save (Command+S on a Mac, Ctrl+S on Windows) and tell Claude it's done.

**Never paste the token into the chat.** If that happened, delete it on GitHub (same **Fine-grained tokens** page: open the token and delete it) and create a new one.

## Verify

`setup_wizard` with step `verify-github` (or `check_setup`) shows `github.auth`, `github.repo` and `github.push` as OK. If `github.push` fails, the token can read but not save: set **Contents** to **Read and write** (edit the token on the same page).

## Then

Run `check_setup` again.
