import { createHash } from 'node:crypto';
import { checkRateLimit } from '@vercel/firewall';
import { logRateLimitFailure, logRateLimitTriggered } from './_diagnostics.mjs';
import { ledgerConfigured, rpc } from './_ledger.mjs';

const NOTE_TIMEOUT_MS = 1500;

// '/api/license-activate?x' -> 'license-activate'. find-key and ops/login share
// this limiter too, so the alert can say which endpoint was refused.
export function rateLimitScope(req) {
  const path = String(req && req.url || '').split('?')[0].replace(/^\/api\//, '').replace(/[^a-z0-9/_-]/gi, '');
  return (path || 'unknown').slice(0, 40);
}

// Counts the refusal for health-watch (table rate_limit_hits). Best-effort and
// bounded: a slow or unreachable ledger must never hold up the response.
export async function noteRateLimitHit(scope) {
  if (!ledgerConfigured()) return;
  let timer;
  try {
    await Promise.race([
      rpc('note_rate_limit_hit', { p_scope: scope }),
      new Promise((resolve) => { timer = setTimeout(resolve, NOTE_TIMEOUT_MS); })
    ]);
  } catch { /* monitoring only */ } finally {
    clearTimeout(timer);
  }
}

export function hashLicenseKey(licenseKey) {
  return createHash('sha256').update(String(licenseKey || ''), 'utf8').digest('hex');
}

// Per-IP limiting is enforced by the Vercel Firewall path rule. This separate,
// programmatic bucket prevents a key from being sprayed across many IPs. Only
// the SHA-256 digest reaches the rate-limit service.
export async function enforceHashedKeyRateLimit(req, res, licenseKey) {
  if (!process.env.VERCEL) return true;
  try {
    const { rateLimited, error } = await checkRateLimit('pass-license-key', {
      rateLimitKey: hashLicenseKey(licenseKey),
      headers: req && req.headers
    });
    if (error === 'not-found') {
      // @vercel/firewall otherwise treats a missing rule as allowed. The rule
      // is a production security dependency, so absence must fail closed.
      logRateLimitFailure('not_configured');
      await noteRateLimitHit('limiter-error');
      res.status(503).json({ ok: false, error: 'temporarily_unavailable', message: 'Service is temporarily unavailable.' });
      return false;
    }
    if (!rateLimited) return true;
    logRateLimitTriggered(licenseKey);
    await noteRateLimitHit(rateLimitScope(req));
    res.setHeader('Retry-After', '60');
    res.status(429).json({ ok: false, error: 'rate_limited', message: 'Too many attempts. Try again later.' });
    return false;
  } catch (error) {
    // The production rule is part of the deployment gate. Fail closed if its
    // service is unavailable instead of silently removing abuse protection.
    logRateLimitFailure(error && error.name || 'check_failed');
    await noteRateLimitHit('limiter-error');
    res.status(503).json({ ok: false, error: 'temporarily_unavailable', message: 'Service is temporarily unavailable.' });
    return false;
  }
}
