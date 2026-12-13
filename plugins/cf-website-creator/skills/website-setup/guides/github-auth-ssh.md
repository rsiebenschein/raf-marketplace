# GitHub access with an SSH key (for developers)

Use this instead of a token when the person already works with SSH keys. A key reaches every repository the GitHub account can reach; for a non-technical owner the token (`github-auth-https.md`) is simpler and narrower.

Checked against GitHub docs "Checking for existing SSH keys", "Generating a new SSH key and adding it to the ssh-agent", "Adding a new SSH key to your GitHub account", "Testing your SSH connection" and "GitHub's SSH key fingerprints" on 2026-12-13. GitHub screen names are as of 2026-12.

Commands run in **Terminal** on a Mac and in **Git Bash** (installed with Git) on Windows, unless marked PowerShell.

## 1. Use SSH for this website

In the settings file (`setup_wizard` step `open-env`) set `GIT_AUTH=ssh` and save. `GITHUB_TOKEN` can stay empty.

## 2. Is there already a key that works?

1. Run `ssh -T git@github.com`.
2. `Hi <account>! You've successfully authenticated` → a key works; check it's the account that owns the repository, then go to **Verify**.
3. `Host key verification failed` or a question about the authenticity of host `github.com` → run `ssh -T git@github.com` in a terminal once, compare the fingerprint with GitHub's published one (Ed25519: `SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU`), type `yes` only if it matches, then repeat step 1.
4. `Permission denied (publickey)` → continue.
5. To see which key SSH offers to GitHub: `ssh -G github.com` and look at the `identityfile` lines. To list existing keys: `ls -al ~/.ssh` (files ending `.pub`). An existing key can be reused: skip to step 4.

## 3. Create a key

1. Run `ssh-keygen -t ecdsa -b 384 -C "owner@example.com"` (GitHub's current example; `-t ed25519` is also accepted).
2. At `Enter a file in which to save the key`, press Enter (or type a new name if a key with that name exists).
3. Type a passphrase twice (recommended).

## 4. Let the computer remember the key

- **Mac:** add to `~/.ssh/config` (create it if needed):
  ```
  Host github.com
    AddKeysToAgent yes
    UseKeychain yes
    IdentityFile ~/.ssh/id_ecdsa
  ```
  then run `ssh-add --apple-use-keychain ~/.ssh/id_ecdsa`. Claude doesn't edit `~/.ssh/config` without asking.
- **Windows:** open PowerShell **as administrator** (Start → type PowerShell → right-click **Windows PowerShell** → **Run as administrator**) and run `Get-Service -Name ssh-agent | Set-Service -StartupType Manual` then `Start-Service ssh-agent`. In a normal window: `ssh-add c:/Users/YOU/.ssh/id_ecdsa`.

## 5. Add the public key to GitHub

1. Copy the **public** key: Mac `pbcopy < ~/.ssh/id_ecdsa.pub`; Windows `cat ~/.ssh/id_ecdsa.pub | clip`. The private key (without `.pub`) never leaves the computer.
2. On github.com: profile picture (top right) → **Settings** → in the **Access** section **SSH and GPG keys** → **New SSH key**.
3. **Title**: e.g. "Website laptop". **Key type**: **Authentication Key**. Paste into **Key**, click **Add SSH key**.

## Several GitHub accounts

Give each key a `Host` alias in `~/.ssh/config` (for example `Host github-personal` with `HostName github.com` and its `IdentityFile`). The website's remote then uses `git@github-personal:owner/repo.git`. Explain this to the person; change `~/.ssh/config` only with their approval.

## Verify

`ssh -T git@github.com` greets the right account, and `check_setup` shows `github.auth` and `github.repo` as OK. Permission to save over SSH is confirmed on the first save.

## Then

Run `check_setup` again.
