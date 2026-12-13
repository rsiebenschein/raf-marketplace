# 01 — Plugin Requirements

Requirements for the plugin itself. Site features (pages, buy links, etc.) come from the presets and the new-site interview (09).

## Functional requirements — editing assistant (see 03)

| ID | Requirement | Priority |
|----|-------------|----------|
| E1 | She can ask Claude to add / edit / remove pages and text in plain language | Must |
| E2 | She can provide images (drag into Claude) and have them placed and optimized | Must |
| E3 | She can ask for look-and-feel changes (colors, fonts, layout) | Should |
| E4 | Every change creates a snapshot of the previous version first | Must |
| E5 | Changes go to a **draft URL** first, and the MCP **returns that link** to her as the result. She publishes either by asking Claude (MCP `publish`, which promotes that exact version) or herself in the dashboard (⋯ → Promote version) | Must |
| E6 | She can list versions and restore any previous one ("undo yesterday's change") | Must |
| E7 | She never has to use a terminal, git, or a code editor | Must |
| E8 | Assistant cannot touch files outside the site folder, cannot delete backups | Must |
| E9 | Credentials are set up once by the developer; she never sees or pastes keys | Must |
| E10 | Works on Windows and macOS, in Claude Code and Claude Desktop | Must |
| E11 | No hardcoded identity: all site, account and backup settings come from a `.env` (template: `.env.example`) | Must |

## Non-functional requirements

| ID | Requirement |
|----|-------------|
| N1 | Hosting provider must be large and established (not a startup that may vanish) |
| N2 | (Later) Domain auto-renews, registered in **her** name, with the developer as an account member. The domain is a one-time setup, separate from the PoC |
| N3 | No vendor lock-in for content: site is plain files that can move to any static host in an hour |
| N4 | Backups exist in at least two places besides the live host (laptop + cloud drive) |
| N5 | HTTPS everywhere, automatic certificate renewal |
| N6 | Secrets never stored in the site folder or in backups |

