const crypto = require('crypto');
const BarcodeScanUser = require('../models/BarcodeScanUser');
const EcomScanUser = require('../models/EcomScanUser');

/* Staff login for the mobile app (16-12-2026).
   Users are created in the ERP (Staff Management -> Barcode Scan User).
   Password format is the ERP's lib/auth.js: scrypt, "salt:hash" (hex). */

function verifyPassword(password, stored) {
  if (!stored || typeof stored !== 'string' || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  try {
    const expected = Buffer.from(hash, 'hex');
    const actual = crypto.scryptSync(String(password), salt, expected.length || 64);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch (err) {
    return false;
  }
}

async function staffLogin(req, res, next) {
  try {
    const loginId = String(req.body?.loginId || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!loginId || !password) {
      return res.status(400).json({ error: 'Enter your Email / Staff ID and password.' });
    }

    const user = await BarcodeScanUser.findOne({ loginId }).lean();
    if (!user || !verifyPassword(password, user.password)) {
      return res.status(401).json({ error: 'Invalid Email / Staff ID or password.' });
    }
    if (String(user.status || 'Active') !== 'Active') {
      return res.status(403).json({ error: 'This account is inactive. Please contact your admin.' });
    }

    await BarcodeScanUser.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } });

    return res.status(200).json({
      user: {
        id: String(user._id),
        name: user.name || user.loginId,
        loginId: user.loginId,
        businessId: user.businessId ? String(user.businessId) : null,
      },
    });
  } catch (err) {
    return next(err);
  }
}

/* E-com login (19-12-2026) - same as staffLogin, but checks the ecomScanStaff
   collection (ERP Staff Management -> E-com Register). staffLogin above is
   unchanged. */
async function ecomLogin(req, res, next) {
  try {
    const loginId = String(req.body?.loginId || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!loginId || !password) {
      return res.status(400).json({ error: 'Enter your Email / Staff ID and password.' });
    }

    const user = await EcomScanUser.findOne({ loginId }).lean();
    if (!user || !verifyPassword(password, user.password)) {
      return res.status(401).json({ error: 'Invalid Email / Staff ID or password.' });
    }
    if (String(user.status || 'Active') !== 'Active') {
      return res.status(403).json({ error: 'This account is inactive. Please contact your admin.' });
    }

    await EcomScanUser.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } });

    return res.status(200).json({
      user: {
        id: String(user._id),
        name: user.name || user.loginId,
        loginId: user.loginId,
        businessId: user.businessId ? String(user.businessId) : null,
        type: 'ecom',
      },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = { staffLogin, ecomLogin, verifyPassword };
