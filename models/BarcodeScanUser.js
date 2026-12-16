const mongoose = require('mongoose');

/* Barcode Scan Staff (16-12-2026) - mobile app staff logins.
   Created / edited in the ERP at Staff Management -> Barcode Scan User
   (ERP models/BarcodeScanUser.js). Same collection `barcodeScanStaff`.
   This backend only READS it for login and stamps lastLoginAt.
   password = scrypt "salt:hash" (ERP lib/auth.js hashPassword). */

const BarcodeScanStaffSchema = new mongoose.Schema(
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

module.exports = mongoose.models.barcodeScanStaff
  || mongoose.model('barcodeScanStaff', BarcodeScanStaffSchema, 'barcodeScanStaff');
