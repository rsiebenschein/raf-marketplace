# Name and email in the website history

Every saved change records a name and an email. They become visible on GitHub (in the private repository), so the owner chooses them. The setup wizard sets them for this website's folder only; nothing else on the computer changes.

Checked against GitHub docs "Setting your username in Git" and "Setting your commit email address" on 2026-12-13. GitHub menu names are as of 2026-12.

## Steps

1. Ask the owner which name to show (for example "Jane Doe"). By default the wizard uses the site name from the settings file.
2. Ask which email address to show. By default the wizard uses CONTACT_EMAIL from the settings file. To keep the real address private, use GitHub's "noreply" address:
   1. On github.com, click the profile picture (top right), then **Settings**.
   2. In the **Access** section of the sidebar, click **Emails**.
   3. Tick **Keep my email addresses private**. The page then shows the noreply address (it ends in `@users.noreply.github.com`).
3. Claude runs `setup_wizard` with step `git-identity`, plus `gitName` and `gitEmail` if the owner chose different ones. An email address isn't secret, so it can be said in the chat.

## Verify

`setup_wizard` reports the name it set, and the `git.identity` item of `check_setup` is OK.

## Then

Run `check_setup` again.
