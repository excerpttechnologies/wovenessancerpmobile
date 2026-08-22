/*
 * Simple shared-secret guard for the Expo app -> backend calls.
 *
 * The Retail ERP's own auth (httpOnly session cookie, see GrooERP[v10]/lib/auth.js)
 * is a web-session model built around a browser and doesn't carry
 * businessId/locationId in the session payload either - so there's no
 * existing per-request business/location context to "inherit" here.
 * Building a full duplicate login system for a single read-only lookup
 * endpoint isn't warranted, so instead every request must present the
 * same MOBILE_API_KEY configured on both sides via the "x-api-key" header.
 */
function apiKeyAuth(req, res, next) {
  const configuredKey = process.env.MOBILE_API_KEY;

  if (!configuredKey) {
    console.warn('[auth] MOBILE_API_KEY is not set - refusing all requests until it is configured.');
    return res.status(500).json({ error: 'Server misconfigured: MOBILE_API_KEY is not set.' });
  }

  const providedKey = req.header('x-api-key');

  if (!providedKey || providedKey !== configuredKey) {
    return res.status(401).json({ error: 'Unauthorized: missing or invalid API key.' });
  }

  next();
}

module.exports = apiKeyAuth;
