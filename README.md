# TTD Autofill Assistant and Tirumala guides

TTD Autofill Assistant is a Chrome and Firefox extension that fills pilgrim details on the official Tirumala Tirupati Devasthanams (TTD) booking websites. This repository holds its website, [ttd-autofill.com](https://ttd-autofill.com/), which also publishes TTD booking release dates and Tirumala planning guides.

- **Install:** [Chrome Web Store](https://chromewebstore.google.com/detail/ttd-autofill-assistant/piiegkjdfbbakjmjdckgdjbbohfjfolg) or [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/ttd-autofill-assistant/)
- **What it does and costs:** [ttd-autofill.com/extension](https://ttd-autofill.com/extension)
- **How to book TTD tickets:** [ttd-autofill.com/booking-guide](https://ttd-autofill.com/booking-guide)
- **Help:** [ttd-autofill.com/support](https://ttd-autofill.com/support)

## What it fills

- **Pilgrim booking:** up to 6 pilgrims, with Aadhaar or passport, visa and OCI details. Needs a pass.
- **Srivani Trust darshan:** up to 9 people. Free.
- **Srivari Seva:** individual applications, and groups of up to 15 members. Free.

Saved details stay in the browser's local storage.

## Disclaimer

This is an independent extension and website, not affiliated with or endorsed by Tirumala Tirupati Devasthanams (TTD), Reddit or r/TirumalaDarshan. It does not book tickets, bypass CAPTCHA, OTP, queues or payments, and provides no booking guarantee.

## Updating the site text

Product facts and the booking guide live in `content/product.mjs`; release dates live in `content/information.mjs`. Run `node scripts/build-information.mjs`, then `npm test`. The build writes the pages, `sitemap.xml` and `llms.txt`.

## Pass API deployment gate

The public API surface is intentionally limited to:

- `POST /api/checkout`
- `POST /api/license-activate`
- `POST /api/license-refresh`
- `POST /api/license-deactivate`
- `POST /api/license-validate`
- `GET /api/config`

Production and Preview must use separately scoped Vercel variables. Production uses the live Dodo base and live 7-day product/entitlement IDs. Preview uses the Dodo test base, a separate signing private key, disabled sales/gate flags, and only explicitly listed `PASS_PREVIEW_ORIGINS`. Never give Preview the Production signing key.

Both rollout switches fail closed when absent:

- `PASS_SALES_ENABLED=false` prevents checkout creation.
- `PASS_GATE_ENABLED=false` temporarily disables extension enforcement through `/api/config`.

Before enabling sales or deploying Production:

1. Run `npm test` and `vercel build --yes`.
2. Pull Production variables into a temporary ignored file and run `npm run validate:dodo`. It must report INR `9900`, `one_time`, `7` days and `1` activation.
3. Review the staged Vercel Firewall IP/hashed-key rule in log mode. Publish it only after confirming the matches, then move it to enforcement after Preview validation.
4. Verify rejected origins, oversized bodies, invalid keys and removed lookup routes reveal no email, key, activation ID, customer record or provider body.
5. Enable `PASS_SALES_ENABLED` only after every check passes. Keep the switch off for rollback.

API logs contain only operation name and provider status/code. Never add request bodies, email addresses, licence keys, entitlement tokens, activation IDs or complete provider responses to logs.

The sanitized Dodo purchase and entitlement baseline is stored in `ops/dodo-inventory-2026-08-10.json`. It contains no customer, payment, refund or licence-key identifiers.
