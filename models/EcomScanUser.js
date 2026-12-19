const mongoose = require('mongoose');

/* E-com Scan Staff (19-12-2026) - logins for the app's E-com Login section.
   Created / edited in the ERP at Staff Management -> E-com Register
   (ERP models/EcomScanUser.js). Same collection `ecomScanStaff` - separate
   from barcodeScanStaff, so the staff login is untouched.
   This backend only READS it for login and stamps lastLoginAt.
   password = scrypt "salt:hash" (ERP lib/auth.js hashPassword). */

const EcomScanStaffSchema = new mongoose.Schema(
  {
    businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'business', default: null },
    name: { type: String, default: '' },
    loginId: { type: String, default: '' },
    password: { type: String, default: '' },
    status: { type: String, default: 'Active' },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true, autoIndex: false }
);

module.exports = mongoose.models.ecomScanStaff
  || mongoose.model('ecomScanStaff', EcomScanStaffSchema, 'ecomScanStaff');
