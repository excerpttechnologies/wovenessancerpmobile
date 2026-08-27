const mongoose = require('mongoose');

const DeliverySchema = new mongoose.Schema(
  {
    businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'business', default: null, index: true },
    locationId: { type: mongoose.Schema.Types.ObjectId, ref: 'companyLocation', default: null, index: true },
    finYear: { type: String, default: '', index: true },
    transactionNo: { type: String, default: '', index: true },
    document: { type: String, default: '' },
    openedAt: { type: Date, default: Date.now },
    transactionDate: { type: Date, default: null },
    transporterId: { type: mongoose.Schema.Types.ObjectId, ref: 'transporter', default: null, index: true },
    lrNumber: { type: String, default: '' },
    bookingDate: { type: Date, default: null },
    supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'contact', default: null },
    invPmNumber: { type: String, default: '' },
    parcelQty: { type: Number, default: null },
    value: { type: Number, default: null },
    freightAmount: { type: Number, default: 0 },
    gstApplicable: { type: String, default: 'No' },
    gstRate: { type: Number, default: 0 },
    inputCgst: { type: Number, default: 0 },
    inputSgst: { type: Number, default: 0 },
    totalFreight: { type: Number, default: 0 },
    autoCharges: { type: Number, default: 0 },
    tips: { type: Number, default: 0 },
    dispatchId: { type: mongoose.Schema.Types.ObjectId, ref: 'dispatch', default: null, index: true },
  },
  { timestamps: true, collection: 'delivery' }
);

module.exports = mongoose.models.delivery || mongoose.model('delivery', DeliverySchema, 'delivery');