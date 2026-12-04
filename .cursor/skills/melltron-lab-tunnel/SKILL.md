---
name: melltron-lab-tunnel
description: >-
  Wire a secure Cloudflare Tunnel for a melltron.*.build lab app: public
  hostname on the office LAN tunnel, machine gate (Access Service Auth or WAF
  header rule), Worker secrets, optional human SSO, and verification. Use when
  adding or fixing a lab tunnel, vsx-tunnel / localai-tunnel / hailo-tunnel
  style Service Auth, Pioneer-style fragile origins, wrangler secret put for
  CLIENT_ID/SECRET, or "secure cloudflare tunnel lab login".
---

# melltron lab tunnel

Playbook for **Worker → private origin** over Cloudflare Tunnel. Humans never hit the tunnel hostname; only the lab Worker does.

## When to use

- New lab needs LAN/device HTTP behind `*.melltron.build`
- Fixing `tunnel_auth` / `offline` / HTTP **414** on a tunnel
- Setting `*_CLIENT_ID` / `*_CLIENT_SECRET` + tunnel URL on a Worker
- Choosing Access Service Auth vs WAF header gate

## Prerequisites

| Need | Notes |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Account token with Workers Scripts Edit, Access Edit, Zone WAF/Firewall, Account Tunnel read |
| `CLOUDFLARE_ACCOUNT_ID` | Ethan.mellon@gmail.com's Account |
| Zone `melltron.build` | Already active |
| LAN tunnel | Prefer **`mellonlab-office`** (same as `localai-tunnel`) |
| Lab Worker | Already deployed (`lab-<name>`), custom domain `<name>.melltron.build` |

Never ask the user to paste secrets into chat. Prefer env secrets + `wrangler secret put` from temp files, then scrub.

## Inputs (ask once)

1. **Lab subdomain** — e.g. `pioneer` → Worker `lab-pioneer`, UI `pioneer.melltron.build`
2. **Tunnel hostname** — e.g. `vsx-tunnel` → `vsx-tunnel.melltron.build`
3. **Origin** — e.g. `172.16.203.135:80` or `localhost:8090` on the connector host
4. **Gate mode** — see [references/gate-modes.md](references/gate-modes.md)
5. **Human SSO?** — usually yes for private labs (`access: sso` in `lab.json`)
6. **Secret names** — e.g. `RECEIVER_CLIENT_ID` / `RECEIVER_CLIENT_SECRET` or reuse `OLLAMA_CLIENT_*`

## Gate choice (do this first)

| Origin class | Mode | Examples |
| --- | --- | --- |
| Normal HTTP server | **`access`** — Access app, Service Auth only | LocalAI, Ollama, Hailo |
| Fragile / embedded HTTP | **`waf-headers`** — **no** Access app; WAF requires Client-Id/Secret headers | Pioneer VSX-33 (Access JWT → **414**) |

Default to `access` unless the origin is known fragile or a probe through Access returns **414**.

**Never** put an Allow-all or email Allow policy on a tunnel hostname.

## Procedure

Follow in order. API details: [references/api-checklist.md](references/api-checklist.md).

### 1. Probe origin on LAN

From a host that can reach the device (not this Cloud Agent unless egress allows):

```bash
curl -sS "http://<origin-host>:<port>/<health-or-status-path>"
```

Stop if this fails.

### 2. Public hostname on the LAN tunnel

Zero Trust → Tunnels → **`mellonlab-office`** (or the connector on that LAN) → Public Hostname:

| Field | Value |
| --- | --- |
| Subdomain | `<tunnel-subdomain>` |
| Domain | `melltron.build` |
| Type | `HTTP` |
| URL | `<origin-host>:<port>` |

No path rewrite. No HTTPS to the LAN origin unless it really speaks TLS.

### 3. Machine gate

**Mode `access`:** Access self-hosted app on `<tunnel-subdomain>.melltron.build`, one policy **Service Auth**, include the lab service token (reuse `lab-ai` when sharing with AI tunnels, or mint `lab-<name>`).

**Mode `waf-headers`:** Do **not** create an Access app on the tunnel host. Create/rotate a service token for Client Id/Secret values only. Add a zone WAF custom rule that **blocks** when host matches and headers are missing/wrong:

- require `cf-access-client-id` eq Client Id
- require `cf-access-client-secret` eq Client Secret

Worker keeps sending `CF-Access-Client-Id` / `CF-Access-Client-Secret` (same as Access mode) so app code stays identical.

### 4. Worker secrets + vars

```bash
npx wrangler secret put <NAME>_CLIENT_ID --name lab-<subdomain>
npx wrangler secret put <NAME>_CLIENT_SECRET --name lab-<subdomain>
```

Vars (committed `wrangler.jsonc`): tunnel URL; if human SSO, `ACCESS_TEAM_DOMAIN` + `ACCESS_AUD`.

Worker `fetch` to the tunnel must send:

```http
CF-Access-Client-Id: <client id>
CF-Access-Client-Secret: <client secret>
```

Use `redirect: "manual"` so Access login redirects surface as `tunnel_auth`, not HTML.

### 5. Human SSO (optional)

Access app on `<subdomain>.melltron.build`, Allow for owner (same as `status.melltron.build`). Copy AUD → `ACCESS_AUD`. Prefer a separate bypass app only for `/_health` if you already use that pattern.

### 6. Verify (required)

```bash
# Tunnel locked without headers
curl -sS -o /dev/null -w "%{http_code}\n" "https://<tunnel>.melltron.build/..."
# expect 403 (WAF) or 302/403 (Access)

# Tunnel opens with headers
curl -sS -D- \
  -H "CF-Access-Client-Id: $CID" \
  -H "CF-Access-Client-Secret: $CSEC" \
  "https://<tunnel>.melltron.build/..."
# expect 200 + origin body — NOT 414

# Lab health
curl -sS "https://<subdomain>.melltron.build/_health"
```

Then open the lab UI (SSO) and confirm live/backend mode, not mock.

If Access mode returns **414** with a Set-Cookie `CF_Authorization`, switch to **`waf-headers`** (delete the tunnel Access app, add WAF rule, keep Worker secrets).

### 7. Registry

When live: `melltron.build` `content/lab.json` → `"status": "live"`, rebuild `public/`.

## Error map

| Symptom | Likely cause |
| --- | --- |
| `tunnel_auth` / Access HTML 403 | Wrong Client Id/Secret, or token not in Access policy |
| WAF 403 with headers | WAF expression mismatch after token rotate — update rule |
| HTTP **414** + Access JWT cookie | Fragile origin — switch to `waf-headers` |
| `offline` / 502/530 | cloudflared down or wrong ingress IP/port |
| `bad_status` | Origin body shape ≠ parser — capture body, fix parser |
| UI stuck mock while URL set | Secrets missing/empty → `liveConfigured` false |

## Do not

- Expose tunnel hostnames to browsers with Allow/email policies
- Put service tokens in committed `vars`
- Re-add Access JWT in front of Pioneer-class devices without a strip path (Transform Rules cannot remove `cf-*` headers)
- Invent a second tunnel connector when `mellonlab-office` already reaches the LAN
- Commit Client Secrets or leave them in `/tmp` — scrub after `wrangler secret put`

## Done when

- [ ] Public hostname → correct LAN origin
- [ ] Gate mode chosen and applied (`access` or `waf-headers`)
- [ ] Worker secrets set; Worker sends Client-Id/Secret headers
- [ ] Probe: no headers → deny; with headers → 200 origin body (not 414)
- [ ] Lab UI shows live/backend (or documented mock fallback)
- [ ] Human SSO + AUD set if the lab is private
- [ ] `lab.json` flipped to `live` when appropriate
