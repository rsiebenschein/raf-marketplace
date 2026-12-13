# The website's settings file (.env)

Each website has one settings file on this computer, **outside** the website folder, so access keys never end up in the website, its history, backups or uploads:

- Mac: `~/.cf-website-creator/sites/<site-id>.env` (in the home folder; the folder name starts with a dot, so Finder hides it)
- Windows: `%USERPROFILE%\.cf-website-creator\sites\<site-id>.env` (e.g. `C:\Users\jane\.cf-website-creator\sites\jane-doe.env`)

Text editor names are as of 2026-12 (TextEdit on macOS, Notepad on Windows).

## Create and open it

1. Claude runs `setup_wizard` with step `create-env`. It copies the blank form, fills in what it already knows (site name, website folder, Worker name, deploy mode) and leaves every access key empty. The file is readable only by the owner's account.
2. The file opens in **TextEdit** (Mac) or **Notepad** (Windows). Later, `setup_wizard` step `open-env` opens it again.
3. To open it by hand: Mac Finder → **Go** → **Go to Folder…** (Shift+Command+G) → type `~/.cf-website-creator/sites` → Return, then right-click the file → **Open With** → **TextEdit**. Windows File Explorer → click the address bar → type `%USERPROFILE%\.cf-website-creator\sites` → Enter, then right-click the file → **Open with** → **Notepad**.

## Fill it in

Each line is `NAME=value`. Paste the value right after `=`, with no spaces around it. Lines starting with `#` are explanations.

| Line | What goes there | Guide |
|------|-----------------|-------|
| `CLOUDFLARE_ACCOUNT_ID` | 32-character Account ID | `cloudflare-account.md` |
| `CLOUDFLARE_API_TOKEN` | Cloudflare access key | `cloudflare-token.md` |
| `GITHUB_REPO` | `owner/name` of the private repository | `github-repo.md` |
| `GITHUB_TOKEN` | GitHub access key (starts with `github_pat_`) | `github-auth-https.md` |
| `BACKUP_DIR` | Full location of a synced folder (optional) | `backup-folder.md` |
| `CONTACT_EMAIL` | Where contact-form messages go (optional) | — |
| `SITE_SOURCE_DIR` | Full location of the website folder (filled in for you) | — |

Then save: **Command+S** in TextEdit, **Ctrl+S** in Notepad. Keep the file name as it is: in Notepad don't use **Save As** with a `.txt` name.

## Rules

- **Never paste access keys into the chat.** Anything typed into Claude is sent to the model and kept in the conversation. If it happened, delete that key at GitHub or Cloudflare and create a new one.
- If `check_setup` lists lines it can't read ("not in the form NAME=value"), open the file and fix those line numbers: often a value was pasted onto its own line.
- If `SITE_SOURCE_DIR` points to an old location (the website folder was moved), replace it with the folder `check_setup` names.

## Verify

`check_setup` shows the `env` item as OK (and `env.site-folder`, if present).

## Then

Run `check_setup` again.
