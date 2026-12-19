// const mongoose = require('mongoose');

// /*
//  * Mirrors GrooERP[v10]/lib/barcodeLabel.js exactly - same field set, same
//  * collection name ("barcodeLabel"). This backend is read-only against this
//  * collection: it never inserts, updates, or deletes BarcodeLabel documents.
//  *
//  * The physical, scannable barcode number that gets printed on the label and
//  * read by the Expo app's camera is the `barcodeGenerated` field (confirmed
//  * in GrooERP[v10]/app/admin/transaction/purchase/barcode-print/[id]/page.jsx,
//  * which feeds `row.barcodeGenerated` straight into JsBarcode/CODE128).
//  * `oldBarcode` is the original supplier-provided barcode typed in during
//  * entry and is kept only as a fallback lookup field.
//  */
// const barcodeLabelSchema = new mongoose.Schema(
//   {
//     grcId: { type: String, default: '' },
//     groupId: { type: String, default: '' },
//     oldBarcode: { type: String, default: '' },
//     itemCode: { type: String, default: '' },
//     batchUnique: { type: String, default: '' },
//     billSlNo: { type: String, default: '' },
//     seq: { type: String, default: '' },
//     dummy: { type: String, default: '' },
//     supplierDescription: { type: String, default: '' },
//     qty: { type: String, default: '' },
//     uom: { type: String, default: '' },
//     hsn: { type: String, default: '' },
//     purRate: { type: String, default: '' },
//     disc: { type: String, default: '' },
//     finalNet: { type: String, default: '' },
//     gst: { type: String, default: '' },
//     printDescription: { type: String, default: '' },
//     retailPrice: { type: String, default: '' },
//     disc2: { type: String, default: '' },
//     offerPrice: { type: String, default: '' },
//     wspPrice: { type: String, default: '' },
//     dpPrice: { type: String, default: '' },
//     fma: { type: String, default: '' },
//     silkMark: { type: String, default: '' },
//     barcodeGenerated: { type: String, default: '' },
//     businessId: { type: String, default: '' },
//     locationId: { type: String, default: '' },
//     finYear: { type: String, default: '' },
//   },
//   { timestamps: true }
// );

// module.exports =
//   mongoose.models.barcodeLabel ||
//   mongoose.model('barcodeLabel', barcodeLabelSchema, 'barcodeLabel');







const mongoose = require('mongoose');

const barcodeLabelSchema = new mongoose.Schema(
  {
    grcId: { type: String, default: '' },
    groupId: { type: String, default: '' },
    oldBarcode: { type: String, default: '' },
    itemCode: { type: String, default: '' },
    batchUnique: { type: String, default: '' },
    billSlNo: { type: String, default: '' },
    seq: { type: String, default: '' },
    dummy: { type: String, default: '' },
    supplierDescription: { type: String, default: '' },
    qty: { type: String, default: '' },
    uom: { type: String, default: '' },
    hsn: { type: String, default: '' },
    purRate: { type: String, default: '' },
    disc: { type: String, default: '' },
    finalNet: { type: String, default: '' },
    gst: { type: String, default: '' },
    printDescription: { type: String, default: '' },
    retailPrice: { type: String, default: '' },
    disc2: { type: String, default: '' },
    offerPrice: { type: String, default: '' },
    wspPrice: { type: String, default: '' },
    dpPrice: { type: String, default: '' },
    fma: { type: String, default: '' },
    silkMark: { type: String, default: '' },
    barcodeGenerated: { type: String, default: '' },
    // unit's own barcode number (e.g. "12A1000") - printed in the label's barcode
    barcodeNo: { type: String, default: '' },
    businessId: { type: String, default: '' },
    locationId: { type: String, default: '' },
    finYear: { type: String, default: '' },

    // image uploaded from mobile app after barcode scan
    imageUrl: { type: String, default: '' },
    filePath: { type: String, default: '' },
    mimeType: { type: String, default: 'image/jpeg' },
    originalName: { type: String, default: 'product-image.jpg' },

    // All product photos from the mobile app (max 5, 15-12-2026). The
    // PRIMARY one is also copied into imageUrl / filePath above, which the
    // ERP and e-commerce read - so they keep working unchanged.
    images: {
      type: [
        new mongoose.Schema(
          {
            imageUrl: { type: String, default: '' },
            filePath: { type: String, default: '' },
            mimeType: { type: String, default: 'image/jpeg' },
            originalName: { type: String, default: '' },
            uploadedAt: { type: Date, default: Date.now },
          },
          { _id: true }
        ),
      ],
      default: undefined,
    },

    // E-COM IMAGES (19-12-2026) - photos from the app's E-com Login, for the
    // e-commerce project. Up to 6 per barcode, NEVER replaced or deleted by
    // the app, and kept apart from `images` above (the staff photo, which
    // is replaced) - so neither flow touches the other's photos.
    ecomImages: {
      type: [
        new mongoose.Schema(
          {
            imageUrl: { type: String, default: '' },
            filePath: { type: String, default: '' },
            mimeType: { type: String, default: 'image/jpeg' },
            originalName: { type: String, default: '' },
            uploadedAt: { type: Date, default: Date.now },
            source: { type: String, default: 'ecom' },
            uploadedById: { type: String, default: '' },
            uploadedBy: { type: String, default: '' },
          },
          { _id: true }
        ),
      ],
      default: undefined,
    },
  },
  { timestamps: true }
);

// collection pinned lowercase, same reasoning as lib/grc.js
module.exports =
  mongoose.models.barcodeLabel ||
  mongoose.model('barcodeLabel', barcodeLabelSchema, 'barcodeLabel');