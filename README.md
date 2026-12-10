# switchboard-marketing

Marketing site for Switchboard, a standard melltron.build lab app served at **switchboard.melltron.build** and listed in `melltron.build/content/lab.json`. Built from `mellonbot/melltron.build-lab-template`: same Worker, edge contract (security headers, strict same-origin CSP, cache policy) and tests. Deliberate exception to LAB-STANDARDS "same mark, fonts": this is the product's public face, so it uses Switchboard theming (its own mark, favicon, fonts and colours), not the melltron.build look. The repo is `switchboard-marketing` because `mell0Z-OS/switchboard-product` is the product itself.

## Status

Live: LAB-006 in `melltron.build` `content/lab.json` (access `public`), Worker `lab-switchboard` on `switchboard.melltron.build`. A listed exception in LAB-STANDARDS.md, because the repo lives in the `mell0Z-OS` org.

## How it fits

```mermaid
flowchart LR
  G["mell0Z-OS/switchboard-marketing<br/>main"] -- "Workers Builds<br/>npx wrangler deploy" --> W["Worker lab-switchboard"]
  W --> D["switchboard.melltron.build"]
  R["melltron.build content/lab.json<br/>(LAB-006)"] -. "links to" .-> D
```

Last checked: 2026-12-09 against `wrangler.jsonc` and `melltron.build` `content/lab.json`.

## Layout
```
public/index.html   the one page: hero, dashboard walkthrough, pilot, FAQ, contact
public/app.css      all styles (no inline style or script; the CSP forbids them)
public/fonts/       Instrument Sans + JetBrains Mono, self-hosted woff2 (SIL OFL 1.1), fingerprinted names so they cache forever
public/favicon.svg  animated Switchboard mark (SMIL only); favicon.ico and apple-touch-icon.png are stills of it
public/og-image.png social preview, 1200×630 (link previews can't animate, so it is a still)
src/                Worker from the template: /_health, /api/*, static assets, finalize()
```

## Commands
`npm ci` · `npm run dev` · `npm run check` (run before every push; CI runs the same)

## Deploy
Cloudflare Workers Builds on `main` (mellonbot Git connection), deploy `npx wrangler deploy`. Worker `lab-switchboard`, custom domain `switchboard.melltron.build` (declared in `wrangler.jsonc`). Branches get preview URLs; workers.dev is off.

## Content rules
- Dashboard screens are HTML recreations with made-up business, machine and agent names. Never put real lab hostnames, ports, agent names or screenshots on this page.
- Contact is `switchboard@melltron.cloud` only. No phone numbers or personal addresses on the public site.
- Changing a font file: re-fingerprint the name (first 8 hex of its sha256) and update `app.css`.

## Edge contract

`src/edge.js` comes from the lab template. See the template README for the [edge contract](https://github.com/mellonbot/melltron.build-lab-template#edge-contract).

## Docs

- [CLAUDE.md](CLAUDE.md): agent notes.
- `.cursor/skills/melltron-lab-tunnel/`: the template's tunnel skill.
- [LAB-STANDARDS.md](https://github.com/mellonbot/melltron.build/blob/main/LAB-STANDARDS.md): rules every lab follows.

## License

See [LICENSE](LICENSE).
