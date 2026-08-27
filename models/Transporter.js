const mongoose = require('mongoose');

/* Transporter Master (Transport Master)

   Freight, autoChargesMode and tipsMode are multi-select: a transporter can
   accept several freight terms and several payment modes, which is why the
   list shows more than one badge per row.

   Collection name pinned lowercase - Mongoose would pluralise it otherwise. */

const LABEL_FIELD = 'transporterName';

const TransporterSchema = new mongoose.Schema(
  {
    businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'business', default: null, index: true },
    locationId: { type: mongoose.Schema.Types.ObjectId, ref: 'companyLocation', default: null, index: true },

    transporterName: { type: String, default: '' },
    transporterCode: { type: String, default: '', index: true },

    freight: { type: [String], default: [] },
    gstApplicable: { type: String, default: 'No' },
    autoChargesMode: { type: [String], default: [] },
    tipsMode: { type: [String], default: [] },

    isActive: { type: String, default: 'Active' },

    // Goods Received transaction fields are kept in this same collection.
    transactionNo: { type: String, default: '' },
    transactionDate: { type: String, default: '' },
    transporter: { type: String, default: '' },
    lrNumber: { type: String, default: '' },
    bookingDate: { type: String, default: '' },
    supplier: { type: String, default: '' },
    supplierName: { type: String, default: '' },
    invoiceNumber: { type: String, default: '' },
    parcelQuantity: { type: Number, default: 0 },
    value: { type: Number, default: 0 },
    freightAmount: { type: Number, default: 0 },
    goodsReceivedGstApplicable: { type: Boolean, default: false },
    autoCharges: { type: Number, default: 0 },
    tips: { type: Number, default: 0 },
    isGoodsReceived: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'transporter' }
);

module.exports = mongoose.models.transporter ||
  mongoose.model('transporter', TransporterSchema, 'transporter');
