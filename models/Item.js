const mongoose = require('mongoose');

/*
 * Mirrors GrooERP[v10]/models/Item.js exactly - same fields, same collection
 * name ("item"). Read-only in this backend: used only to enrich a scanned
 * BarcodeLabel row with the item's name/description/image via itemCode,
 * since BarcodeLabel itself only stores supplierDescription/printDescription.
 */
const ItemSchema = new mongoose.Schema(
  {
    businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'business', default: null, index: true },
    name: { type: String, default: '' },
    subGroupId: { type: mongoose.Schema.Types.ObjectId, ref: 'productGroup', default: null },
    uomId: { type: mongoose.Schema.Types.ObjectId, ref: 'uom', default: null },
    hsnId: { type: mongoose.Schema.Types.ObjectId, ref: 'hsn', default: null },
    uniqueBarcode: { type: String, default: 'No' },
    offerPriceNetPrice: { type: String, default: 'No' },
    filterId: { type: mongoose.Schema.Types.ObjectId, ref: 'productFilter', default: null },
    prefix: { type: String, default: '' },
    itemCode: { type: String, default: '' },
    rsp: { type: Number, default: null },
    wsp: { type: Number, default: null },
    rspOfferPercent: { type: Number, default: null },
    image: { type: String, default: '' },
    description: { type: String, default: '' },
    attributeAddonIds: { type: [mongoose.Schema.Types.ObjectId], default: [] },
    itemType: { type: String, default: 'Simple' },
  },
  { timestamps: true }
);

module.exports = mongoose.models.item || mongoose.model('item', ItemSchema, 'item');
