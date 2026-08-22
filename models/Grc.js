const mongoose = require('mongoose');

/*
 * Mirrors GrooERP[v10]/models/Grc.js exactly - same fields, same collection
 * name ("grc"). Read-only in this backend: used only to resolve a scanned
 * item's GRC Number for display, never written to.
 */
const GrcSchema = new mongoose.Schema(
  {
    businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'business', default: null, index: true },
    locationId: { type: mongoose.Schema.Types.ObjectId, ref: 'companyLocation', default: null, index: true },
    finYear: { type: String, default: '', index: true },
    supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'contact', default: null },
    vendorGstNo: { type: String, default: '' },
    grcDate: { type: Date, default: null },
    vendorDocNo: { type: String, default: '' },
    purchaseTermId: { type: mongoose.Schema.Types.ObjectId, ref: 'purchaseTerm', default: null },
    grcNumber: { type: String, default: '' },
    purchaseGroupId: { type: mongoose.Schema.Types.ObjectId, ref: 'purchaseGroup', default: null },
    occasion: { type: String, default: '' },
    agentId: { type: mongoose.Schema.Types.ObjectId, ref: 'contact', default: null },
    logisticId: { type: mongoose.Schema.Types.ObjectId, ref: 'logistic', default: null },
    stockPointId: { type: mongoose.Schema.Types.ObjectId, ref: 'stockPoint', default: null },
    vendorInvoiceCopy: { type: String, default: '' },
    vendorWaybill: { type: String, default: '' },
    taxable: { type: Number, default: 0 },
    totalQuantity: { type: Number, default: 0 },
    gst: { type: Number, default: 0 },
    netAmount: { type: Number, default: 0 },
    purchaseInvoiceId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
    items: { type: mongoose.Schema.Types.Mixed, default: [] },
  },
  { timestamps: true }
);

module.exports = mongoose.models.grc || mongoose.model('grc', GrcSchema, 'grc');
