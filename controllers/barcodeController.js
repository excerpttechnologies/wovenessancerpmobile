const mongoose = require('mongoose');
const fs = require('fs');
const BarcodeLabel = require('../models/BarcodeLabel');
const Grc = require('../models/Grc');
const Item = require('../models/Item');
const ProductImage = require('../models/ProductImage');

/*
 * Fields that must NEVER be sent to the mobile app or shown on the
 * Product Details screen, per the "no price" requirement. Kept as an
 * explicit denylist here (in addition to only selecting safe fields
 * below) so it's obvious at a glance what is being withheld and why.
 */
const PRICE_FIELDS = [
  'purRate',
  'disc',
  'finalNet',
  'retailPrice',
  'disc2',
  'offerPrice',
  'wspPrice',
  'dpPrice',
  'fma',
  'taxable',
  'netAmount',
  'rsp',
  'wsp',
  'rspOfferPercent',
];

function buildScopeFilter(query) {
  const filter = {};
  const { businessId, locationId, finYear } = query;

  if (businessId) filter.businessId = String(businessId);
  if (locationId) filter.locationId = String(locationId);
  if (finYear) filter.finYear = String(finYear);

  return filter;
}

/*
 * GET /api/barcode/:barcode
 *
 * Looks up a scanned barcode in the SAME MongoDB database the Retail ERP
 * writes to. Primary match is against `barcodeGenerated` (the actual
 * physical/scannable CODE128 value printed on the label). Falls back to
 * `oldBarcode` (the supplier-provided barcode captured at entry) so items
 * that were labelled before the ERP's own numbering was generated still
 * resolve.
 *
 * Never returns price fields (see PRICE_FIELDS above).
 */
async function getByBarcode(req, res, next) {
  try {
    const raw = req.params.barcode;
    const barcode = typeof raw === 'string' ? raw.trim() : '';

    if (!barcode) {
      return res.status(400).json({ error: 'A barcode value is required.' });
    }

    const scopeFilter = buildScopeFilter(req.query);

    const label = await BarcodeLabel.findOne({
      ...scopeFilter,
      $or: [{ barcodeGenerated: barcode }, { oldBarcode: barcode }],
    }).lean();

    if (!label) {
      return res.status(404).json({ error: 'No item found for this barcode.' });
    }

    // Enrich with the Item master (name/description/image) via itemCode,
    // and the parent GRC (grcNumber/grcDate) via grcId - both best-effort,
    // read-only lookups. Missing either one still lets the label details
    // through, since BarcodeLabel already carries most identifying fields.
    const itemLookup =
      label.itemCode &&
      Item.findOne({
        itemCode: label.itemCode,
        ...(label.businessId && mongoose.isValidObjectId(label.businessId)
          ? { businessId: label.businessId }
          : {}),
      }).lean();

    const grcLookup =
      label.grcId && mongoose.isValidObjectId(label.grcId) ? Grc.findById(label.grcId).lean() : null;

    const [item, grc] = await Promise.all([itemLookup || null, grcLookup]);

    const responseBody = {
      barcode: label.barcodeGenerated || label.oldBarcode || barcode,
      itemCode: label.itemCode || '',
      itemName: item?.name || '',
      itemDescription: item?.description || '',
      itemImage: item?.image || '',
      supplierDescription: label.supplierDescription || '',
      printDescription: label.printDescription || '',
      batchNumber: label.batchUnique || '',
      billSlNo: label.billSlNo || '',
      qty: label.qty || '',
      uom: label.uom || '',
      hsn: label.hsn || '',
      gst: label.gst || '',
      silkMark: label.silkMark || '',
      grcNumber: grc?.grcNumber || '',
      grcDate: grc?.grcDate || null,
    };

    // Defensive last-line check: strip anything that accidentally matches
    // a known price field name, in case the response shape ever changes.
    for (const key of PRICE_FIELDS) {
      if (key in responseBody) delete responseBody[key];
    }

    return res.status(200).json({
      item: responseBody,
      data: {
        barcodeLabel: label,
        item: item || null,
        grc: grc || null,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function getAllData(req, res, next) {
  try {
    const scopeFilter = buildScopeFilter(req.query);
    const [grcs, barcodeLabels, items] = await Promise.all([
      Grc.find(scopeFilter).sort({ updatedAt: -1 }).lean(),
      BarcodeLabel.find(scopeFilter).sort({ updatedAt: -1 }).lean(),
      Item.find(req.query.businessId ? { businessId: String(req.query.businessId) } : {})
        .sort({ updatedAt: -1 })
        .lean(),
    ]);

    return res.status(200).json({ grcs, barcodeLabels, items });
  } catch (err) {
    return next(err);
  }
}

async function saveProductImage(req, res, next) {
  let uploadedFile;
  try {
    const barcodeGenerated = String(req.body.barcodeGenerated || '').trim();
    const itemCode = String(req.body.itemCode || '').trim();

    if (!barcodeGenerated) return res.status(400).json({ error: 'barcodeGenerated is required.' });
    if (!req.file) return res.status(400).json({ error: 'Product image is required.' });
    uploadedFile = req.file;

    const imageUrl = `${req.protocol}://${req.get('host')}/uploads/itemsbarcodeimage/${req.file.filename}`;

    const savedImage = await ProductImage.create({
      barcodeGenerated,
      itemCode,
      imageUrl,
      filePath: req.file.path,
      mimeType: req.file.mimetype,
      originalName: req.file.originalname || 'product-image.jpg',
    });

    return res.status(201).json({
      message: 'Product image submitted successfully.',
      image: {
        id: savedImage._id,
        barcodeGenerated: savedImage.barcodeGenerated,
        itemCode: savedImage.itemCode,
        imageUrl: savedImage.imageUrl,
        createdAt: savedImage.createdAt,
      },
    });
  } catch (err) {
    if (uploadedFile?.path) {
      await fs.promises.unlink(uploadedFile.path).catch(() => undefined);
    }
    return next(err);
  }
}

module.exports = { getAllData, getByBarcode, saveProductImage };
