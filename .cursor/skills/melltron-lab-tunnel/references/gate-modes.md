# Gate modes

Two ways to keep a melltron lab tunnel private. The **Worker always sends** `CF-Access-Client-Id` and `CF-Access-Client-Secret`. Only the edge enforcement differs.

## `access` — Cloudflare Access Service Auth

```
Worker ──CF-Access-Client-*──▶ Access (Service Auth) ──JWT──▶ Tunnel ──▶ Origin
```

**Use when** the origin is a normal HTTP stack (LocalAI, Ollama, Hailo, Node, etc.).

**Setup**

1. Zero Trust → Access → Applications → Self-hosted on `<tunnel>.melltron.build`
2. One policy: Action **Service Auth**, Include the service token
3. No Allow / email policies on this app
4. Prefer reusing token `lab-ai` (AI tunnels) or mint `lab-<name>`

**Pros:** Native Zero Trust, token rotation, Access logs  
**Cons:** Access injects `Cf-Access-Jwt-Assertion` (and may set a large `CF_Authorization` cookie). Some embedded servers return **HTTP 414**.

**Reference labs:** `localai-tunnel`, `hailo-tunnel`, `ollama-tunnel` (`melltron-ai`).

## `waf-headers` — WAF custom rule (no Access)

```
Worker ──CF-Access-Client-*──▶ WAF (require headers) ──▶ Tunnel ──▶ Origin
```

**Use when** Access through the tunnel yields **414**, or the origin is an embedded/IoT HTTP server (Pioneer Elite VSX-33 StatusHandler).

**Setup**

1. Do **not** attach an Access application to the tunnel hostname (delete it if present)
2. Keep a Zero Trust **service token** only as a source of Client Id + Secret values
3. Zone `melltron.build` → WAF custom ruleset (`http_request_firewall_custom`): **block** unless host is the tunnel **and** both headers match the token values
4. Put the same Id/Secret on the Worker via `wrangler secret put`

**Pros:** No JWT to origin; Worker code unchanged  
**Cons:** Secret appears in the WAF expression (visible to Cloudflare account admins); rotate token ⇒ update WAF rule and Worker secrets together

**Reference lab:** `vsx-tunnel` → Pioneer (`melltron.build-pioneer`), Nov 2026.

## Decision rule

1. Prefer **`access`**.
2. Probe with service token headers. If response is **414** and `Set-Cookie: CF_Authorization=…`, switch to **`waf-headers`**.
3. Never “fix” 414 by Allow-all on the tunnel host.

## Header contract (both modes)

```http
CF-Access-Client-Id: <token client id ending in .access>
CF-Access-Client-Secret: <token client secret>
```

Worker tips:

- `redirect: "manual"` on tunnel `fetch` so Access 302 becomes `tunnel_auth`
- Treat Access HTML **403** as `tunnel_auth` (not vague `upstream`)
- Optional: fall back to mock DO when live fails so the lab UI stays usable
