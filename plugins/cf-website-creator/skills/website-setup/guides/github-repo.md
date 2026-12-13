# Create the private GitHub repository

Every change to the website is pushed to a private GitHub repository, so there is always an off-site copy (and, later, git deploy mode builds from it). One repository per website.

Checked against GitHub docs "Creating a new repository" on 2026-12-13. GitHub screen names are as of 2026-12.

If the owner has no GitHub account yet: go to https://github.com/signup and follow the steps (email, password, username, email verification).

## Option A: on github.com

1. Sign in at https://github.com.
2. In the upper-right corner of any page, click **+**, then **New repository**.
3. Leave **Choose a template** as **No template**.
4. **Owner**: the owner's account.
5. **Repository name**: e.g. `jane-doe-site` (letters, digits, `.`, `-`, `_`).
6. Visibility: choose **Private**.
7. Leave the README, `.gitignore` and license options off: the website tools push the first files themselves, and pre-filled files would get in the way.
8. If a hash algorithm choice is shown, keep the default (**SHA-1**).
9. Click **Create repository**.

## Option B: with the GitHub CLI (if `gh auth status` shows a signed-in account)

Claude may offer: `gh repo create owner/jane-doe-site --private`. Ask the owner first; it creates the repository in their account.

## Put it in the settings file

1. `setup_wizard` step `open-env` opens the settings file.
2. On the line `GITHUB_REPO=`, write `owner/repository-name` (for example `jane/jane-doe-site`). This isn't secret.
3. Save. Then create the access key: `github-auth-https.md` (or `github-auth-ssh.md`), giving it access to this repository.

Claude connects the website folder to the repository on the first save; nothing else to do here.

## Verify

`check_setup` shows `github.repo` as OK. If it says GitHub can't find the repository, check the spelling and that the token lists this repository under **Repository access**.

## Then

Run `check_setup` again.
