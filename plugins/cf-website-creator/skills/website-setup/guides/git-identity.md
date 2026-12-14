# Name and email in the website history

Every saved change records a name and an email. Anyone who can see the website's GitHub repository sees them, so the owner chooses them. They are set for this website's folder only; the computer's own git settings are never used (they may belong to someone else, such as a developer's work account) and nothing else on the computer changes.

Checked against GitHub docs "Setting your username in Git" and "Setting your commit email address" on 2026-12-13; defaults changed 2026-12-14 (D74). GitHub menu names are as of 2026-12.

## Steps

1. Ask the owner which name to show (for example "Jane Doe", or a made-up name). By default the wizard uses the site name from the settings file.
2. An email is optional. By default the wizard uses a private placeholder address, `website@<site id>.invalid`, which can't belong to anyone. Only if the owner wants their own GitHub account linked to the changes, use GitHub's "noreply" address:
   1. On github.com, click the profile picture (top right), then **Settings**.
   2. In the **Access** section of the sidebar, click **Emails**.
   3. Tick **Keep my email addresses private**. The page then shows the noreply address (it ends in `@users.noreply.github.com`).
3. Claude runs `setup_wizard` with step `git-identity`, plus `gitName` and/or `gitEmail` if the owner chose them. A name or email isn't secret, so it can be said in the chat. Changes saved before keep the name they were saved with: the history is never rewritten.

## Verify

`setup_wizard` reports the name it set, and the `git.identity` item of `check_setup` is OK.

## Then

Run `check_setup` again.
