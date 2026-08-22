const mongoose = require('mongoose');

const ProductImageSchema = new mongoose.Schema(
  {
    barcodeGenerated: { type: String, required: true, index: true },
    itemCode: { type: String, default: '' },
    imageUrl: { type: String, required: true },
    filePath: { type: String, required: true },
    mimeType: { type: String, default: 'image/jpeg' },
    originalName: { type: String, default: 'product-image.jpg' },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.ProductImage || mongoose.model('ProductImage', ProductImageSchema, 'productImage');
