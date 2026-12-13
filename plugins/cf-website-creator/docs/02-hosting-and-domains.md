# 02 — Domain, Hosting & Email

> Prices approximate as of late 2026. Verify before buying.

## Three separate concerns

| Concern | When | Who | Touched by the MCP? |
|---------|------|-----|---------------------|
| Hosting (Cloudflare account + Worker) | **Now (PoC)** | Developer | **Yes** — every draft/publish |
| Domain | Later, one-time | Developer, with the owner | **No** |
| Email | Not needed | — | No |

The domain is a **one-time attachment** on top of hosting. Until then the site lives at a free address like `my-site.<account>.workers.dev`. Attaching a domain later is a few clicks in the Cloudflare dashboard (Worker → Settings → Domains & Routes → Add Custom Domain). Cloudflare creates the DNS record and HTTPS certificate. Nothing in the site code or the MCP changes.

The only real dependency: anything printed (QR codes, business cards) must wait until the domain exists.

## Hosting — Cloudflare Workers (static assets)

Cloudflare now steers new sites to **Workers with static assets** instead of the older **Pages** product. For us the important feature is **versions**, which match the draft-then-publish flow:

| Step | Command (run by the MCP) | Result |
|------|--------------------------|--------|
| Upload draft | `wrangler versions upload` | New version + **Version URL** (private-ish preview link). Live site unchanged. |
| Publish | `wrangler versions deploy <version-id>` | That version becomes live |
| Publish from dashboard | Workers & Pages → site → **Deployments** → version row **⋯** → **Promote version** (verified 2026-12-13) | Same, no Claude needed |
| Undo | `wrangler rollback` or dashboard Rollback | Any of the last **100** versions can be made live again |

Notes:
- Version URLs need `preview_urls = true` and the workers.dev subdomain enabled in the Wrangler config.
- Cloudflare also has a newer **Previews** feature (`wrangler preview`) built for branches and pull requests. Version URLs fit us better because the dashboard can deploy that exact version.
- Free plan: requests for static files are free and unlimited. HTTPS and the CDN are included.
- No GitHub required: wrangler uploads straight from the laptop.

### PoC → the owner's real account

PoC runs in a **test Cloudflare account**. Moving to the owner's own account means creating her account, putting her account ID and token in the `.env`, and deploying. This also proves the kit is reusable (see 03).

### Why Workers and not Pages (checked against Cloudflare docs, 2026-12-12)

| Fact | Source |
|------|--------|
| Pages overview: "For new static and full-stack applications, use Cloudflare Workers." | developers.cloudflare.com/pages |
| Pages Direct Upload: "For new static asset deployments, use Workers Static Assets." | Pages → Direct Upload |
| Pages rollback: "preview deployments are not valid rollback targets", so a preview can't be published from the dashboard. Publishing means uploading again to production. | Pages → Rollbacks |
| Workers: any of the 100 most recent versions can be made live from the dashboard or with Wrangler | Workers changelog 2025-09-11 |

Pages still works and isn't going away soon. Workers is simply the product Cloudflare is investing in, and it fits the draft → publish flow better. It costs the same ($0) and has the same CDN and HTTPS.

### Alternatives considered

| Host | Why not (for now) |
|------|-------------------|
| Cloudflare Pages | See above. A valid fallback with the same account and nearly the same tooling. |
| Netlify | Also has draft and production deploys. Free tier limits have tightened. A fine fallback. |
| GitHub Pages | Needs git workflow, no drafts |
| Vercel Hobby | Terms prohibit commercial use |
| Shared PHP hosting | Not needed: there is no server-side code |

## Domain (later, one-time)

| Registrar | .com / yr | Renewal | Notes |
|-----------|-----------|---------|-------|
| **Cloudflare Registrar** | ~$11.17 | Same (at cost) | Same account as hosting, so no DNS setup. Must use Cloudflare nameservers (fine for us). **Chosen.** |
| Porkbun | ~$11.81 | ~$11.81 | Good alternative if the nameservers ever need to point elsewhere. |
| Namecheap | ~$10 | ~$15–17 | OK |
| GoDaddy | promo | **~$22+** | Avoid: renewals are expensive and full of upsells |

When the time comes: put the domain in her name with auto-renew and register it for several years, since the URL will be printed.

## Email

**Decision: no domain email.** Contact goes straight to her existing Gmail:
- Contact form: Web3Forms or Formspree (free tier, delivers to a Gmail address), or a plain `mailto:` link.
- If a branded address is ever wanted, Cloudflare Email Routing can forward `hello@herdomain` to Gmail for free.
