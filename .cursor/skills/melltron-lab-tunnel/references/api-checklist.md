# Cloudflare API checklist

Assumes `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in the environment. Never print secret values; write to mode-`600` temp files and `shred`/`rm` after use.

Base: `https://api.cloudflare.com/client/v4`  
Auth: `Authorization: Bearer $CLOUDFLARE_API_TOKEN`

## Resolve IDs

```bash
# Account already in CLOUDFLARE_ACCOUNT_ID
# Zone
curl -sS -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  "$API/zones?name=melltron.build"
# → result[0].id

# Tunnels (pick mellonlab-office)
curl -sS -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  "$API/accounts/$ACCOUNT_ID/cfd_tunnel"
```

Public hostnames are often edited in the dashboard (tunnel config versions). Prefer dashboard for ingress if the API config shape is unfamiliar; verify DNS resolves for `<tunnel>.melltron.build`.

## Service tokens

```bash
# List (id + client_id only — secret never returned)
GET /accounts/$ACCOUNT_ID/access/service_tokens

# Create (returns client_secret once)
POST /accounts/$ACCOUNT_ID/access/service_tokens
{"name":"lab-<name>","duration":"8760h"}

# Rotate (returns new client_secret)
POST /accounts/$ACCOUNT_ID/access/service_tokens/$TOKEN_UUID/rotate
```

Save `client_id` / `client_secret` to temp files → `npx wrangler secret put … < file`.

## Mode `access` — Access app

```bash
# Create self-hosted app (fields vary slightly by API version)
POST /accounts/$ACCOUNT_ID/access/apps
# domain: <tunnel>.melltron.build, type: self_hosted

# Policy: Service Auth
POST /accounts/$ACCOUNT_ID/access/apps/$APP_ID/policies
{
  "name": "Service Auth",
  "decision": "non_identity",
  "include": [{ "service_token": { "token_id": "<uuid>" } }]
}
```

Human SSO app on `<lab>.melltron.build`: `decision: allow`, Include owner email/IdP group; copy `aud` into Worker `ACCESS_AUD`.

## Mode `waf-headers` — WAF rule

1. `DELETE /accounts/$ACCOUNT_ID/access/apps/$TUNNEL_APP_ID` if an Access app exists on the tunnel host.
2. Upsert zone entrypoint:

```bash
PUT /zones/$ZONE_ID/rulesets/phases/http_request_firewall_custom/entrypoint
```

Example rule (substitute real id/secret; escape JSON carefully):

```json
{
  "rules": [{
    "action": "block",
    "enabled": true,
    "description": "<tunnel>: require lab Worker Client-Id/Secret (no Access JWT)",
    "expression": "(http.host eq \"<tunnel>.melltron.build\" and not (any(http.request.headers[\"cf-access-client-id\"][*] eq \"<CLIENT_ID>\") and any(http.request.headers[\"cf-access-client-secret\"][*] eq \"<CLIENT_SECRET>\")))"
  }]
}
```

**Note:** Transform Rules **cannot** `remove` headers beginning with `cf-` — do not try to strip `Cf-Access-Jwt-Assertion`; use `waf-headers` instead.

## Worker secrets

```bash
cd /path/to/lab-repo
npx wrangler secret put RECEIVER_CLIENT_ID --name lab-<subdomain> < /tmp/cid
npx wrangler secret put RECEIVER_CLIENT_SECRET --name lab-<subdomain> < /tmp/csec
npx wrangler secret list --name lab-<subdomain>   # names only
```

Optional immediate deploy: `npx wrangler deploy` (still open a PR for code/docs changes).

## Verify

```bash
# Deny
curl -sS -o /dev/null -w "%{http_code}\n" "https://<tunnel>.melltron.build/..."

# Allow
curl -sS -D- \
  -H "CF-Access-Client-Id: $(cat /tmp/cid)" \
  -H "CF-Access-Client-Secret: $(cat /tmp/csec)" \
  "https://<tunnel>.melltron.build/..."
```

Expect **200** and a real origin body. **414** + `CF_Authorization` cookie ⇒ abandon Access, switch to `waf-headers`.

## Scrub

```bash
shred -u /tmp/cid /tmp/csec /tmp/*token*.json 2>/dev/null || rm -f /tmp/cid /tmp/csec
```
