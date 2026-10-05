const mongoose = require('mongoose');
const fs = require('fs');
const BarcodeLabel = require('../models/BarcodeLabel');
const Grc = require('../models/Grc');
const Item = require('../models/Item');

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
 * Returns the complete BarcodeLabel document, plus enriched item and GRC data.
 */
async function getByBarcode(req, res, next) {
  try {
    const raw = req.params.barcode;
    const barcode = typeof raw === 'string' ? raw.trim() : '';
    /* what the phone actually sent - JSON.stringify shows hidden characters
       (scanner prefixes, odd spaces) that would stop a match */
    console.log('[scan]', JSON.stringify(barcode), JSON.stringify(req.query));

    if (!barcode) {
      return res.status(400).json({ error: 'A barcode value is required.' });
    }

    const scopeFilter = buildScopeFilter(req.query);
    const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    /* ONE VALUE, TWO SPELLINGS. The ERP stores a composed barcode with
       spaces round the stars - "G537 * 05198 * 1 * 1" - but the label's
       bars encode it WITHOUT them - "G537*05198*1*1" (ERP
       lib/barcodeValue.js canonicalBarcodeValue). An exact match therefore
       found nothing for any label printed that way. The scanned value is
       split on '*' and re-joined with optional spaces, so either spelling
       matches the other. */
    const parts = barcode.split('*').map((p) => p.trim()).filter(Boolean);
    const barcodeRegex = new RegExp(
      `^\\s*${parts.map(escape).join('\\s*\\*\\s*')}\\s*$`,
      'i'
    );

    /* Read through the raw collection: the mobile schema is a subset of the
       ERP's and does not declare barcodeNo / status. */
    const labels = BarcodeLabel.collection;

    /* The label itself first - its composed value, its own unit number
       (barcodeNo, "9A2317" - what the ERP's POS scans), or its old barcode.
       Of several matches, an in-stock unit wins. Only when nothing answers
       does the item-code fallback run, since one item code is shared by
       many units. */
    const byLabel = await labels
      .find({
        ...scopeFilter,
        $or: [
          { barcodeGenerated: barcodeRegex },
          { barcodeNo: barcodeRegex },
          { oldBarcode: barcodeRegex },
        ],
      })
      .limit(20)
      .toArray();
    const label =
      byLabel.find((r) => r.status === 'IN_STOCK') ||
      byLabel[0] ||
      (await labels.findOne({ ...scopeFilter, itemCode: barcodeRegex }));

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
      ...label,
      barcode: label.barcodeGenerated || label.oldBarcode || barcode,
      itemCode: label.itemCode || '',
      itemName: item?.name || '',
      itemDescription: item?.description || '',
      itemImage: label.imageUrl || item?.image || '',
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
    const previewLimit = Math.min(Math.max(Number(req.query.limit) || 25, 1), 100);
    const [grcs, barcodeLabels, items] = await Promise.all([
      Grc.find(scopeFilter).sort({ updatedAt: -1 }).limit(previewLimit).lean(),
      BarcodeLabel.find(scopeFilter).sort({ updatedAt: -1 }).limit(previewLimit).lean(),
      Item.find(req.query.businessId ? { businessId: String(req.query.businessId) } : {})
        .sort({ updatedAt: -1 })
        .limit(previewLimit)
        .lean(),
    ]);

    return res.status(200).json({ grcs, barcodeLabels, items });
  } catch (err) {
    return next(err);
  }
}

// async function saveProductImage(req, res, next) {
//   let uploadedFile;

//   try {
//     console.log('\n========== PRODUCT IMAGE UPLOAD ==========');
//     console.log('BODY:', req.body);
//     console.log('FILE:', req.file);

//     const barcodeGenerated = String(req.body.barcodeGenerated || '').trim();
//     const itemCode = String(req.body.itemCode || '').trim();

//     console.log('BARCODE RECEIVED:', JSON.stringify(barcodeGenerated));
//     console.log('ITEM CODE RECEIVED:', JSON.stringify(itemCode));

//     if (!barcodeGenerated) {
//       return res.status(400).json({
//         error: 'barcodeGenerated is required.',
//       });
//     }

//     if (!req.file) {
//       return res.status(400).json({
//         error: 'Product image is required.',
//       });
//     }

//     uploadedFile = req.file;

//     const imageUrl =
//       `${req.protocol}://${req.get('host')}` +
//       `/uploads/itemsbarcodeimage/${req.file.filename}`;

//     const relativeFilePath =
//       `/uploads/itemsbarcodeimage/${req.file.filename}`;

//     console.log('IMAGE URL:', imageUrl);
//     console.log('RELATIVE FILE PATH:', relativeFilePath);

//     // Escape special regex characters in barcode.
//     const escapedBarcode = barcodeGenerated.replace(
//       /[.*+?^${}()|[\]\\]/g,
//       '\\$&'
//     );

//     // Exact barcode match, ignoring case and accidental whitespace.
//     const barcodeRegex = new RegExp(
//       `^\\s*${escapedBarcode}\\s*$`,
//       'i'
//     );

//     const existingLabel = await BarcodeLabel.findOne({
//       $or: [
//         { barcodeGenerated: barcodeRegex },
//         { oldBarcode: barcodeRegex },
//       ],
//     }).lean();

//     console.log('EXISTING LABEL FOUND:', existingLabel);

//     if (!existingLabel) {
//       console.log('❌ NO BARCODE LABEL FOUND');

//       await fs.promises.unlink(req.file.path).catch(() => undefined);

//       return res.status(404).json({
//         error: `No BarcodeLabel found for barcode: ${barcodeGenerated}`,
//       });
//     }

//     const savedLabel = await BarcodeLabel.findByIdAndUpdate(
//       existingLabel._id,
//       {
//         $set: {
//           ...(itemCode ? { itemCode } : {}),
//           imageUrl: imageUrl,
//           filePath: relativeFilePath,
//           mimeType: req.file.mimetype || 'image/jpeg',
//           originalName: req.file.originalname || req.file.filename,
//         },
//       },
//       {
//         new: true,
//         runValidators: true,
//       }
//     ).lean();

//     console.log('========== SAVED LABEL ==========');
//     console.log({
//       id: savedLabel._id,
//       barcodeGenerated: savedLabel.barcodeGenerated,
//       oldBarcode: savedLabel.oldBarcode,
//       itemCode: savedLabel.itemCode,
//       imageUrl: savedLabel.imageUrl,
//       filePath: savedLabel.filePath,
//       mimeType: savedLabel.mimeType,
//       originalName: savedLabel.originalName,
//     });
//     console.log('================================\n');

//     return res.status(200).json({
//       message: 'Product image submitted successfully.',
//       image: {
//         id: savedLabel._id,
//         barcodeGenerated: savedLabel.barcodeGenerated,
//         itemCode: savedLabel.itemCode,
//         imageUrl: savedLabel.imageUrl,
//         filePath: savedLabel.filePath,
//         mimeType: savedLabel.mimeType,
//         originalName: savedLabel.originalName,
//         createdAt: savedLabel.updatedAt,
//       },
//     });
//   } catch (err) {
//     console.error('❌ PRODUCT IMAGE UPLOAD ERROR:', err);

//     if (uploadedFile?.path) {
//       await fs.promises.unlink(uploadedFile.path).catch(() => undefined);
//     }

//     return next(err);
//   }
// }


async function saveProductImage(req, res, next) {
  let uploadedFile;

  try {
    const barcodeLabelId = String(req.body.barcodeLabelId || '').trim();
    const barcodeGenerated = String(req.body.barcodeGenerated || '').trim();
    const itemCode = String(req.body.itemCode || '').trim();

    if (!barcodeLabelId) {
      return res.status(400).json({
        error: 'barcodeLabelId is required.',
      });
    }

    if (!mongoose.isValidObjectId(barcodeLabelId)) {
      return res.status(400).json({
        error: 'Invalid barcodeLabelId.',
      });
    }

    if (!req.file) {
      return res.status(400).json({
        error: 'Product image is required.',
      });
    }

    uploadedFile = req.file;

    const imageUrl =
      `${req.protocol}://${req.get('host')}` +
      `/uploads/itemsbarcodeimage/${req.file.filename}`;

    const filePath =
      `/uploads/itemsbarcodeimage/${req.file.filename}`;

    console.log('========== IMAGE UPDATE ==========');
    console.log('BARCODE LABEL ID:', barcodeLabelId);
    console.log('BARCODE:', barcodeGenerated);
    console.log('IMAGE URL:', imageUrl);

    const savedLabel = await BarcodeLabel.findByIdAndUpdate(
      barcodeLabelId,
      {
        $set: {
          ...(itemCode ? { itemCode } : {}),
          imageUrl,
          filePath,
          mimeType: req.file.mimetype || 'image/jpeg',
          originalName: req.file.originalname || req.file.filename,
        },
      },
      {
        new: true,
        runValidators: true,
      }
    ).lean();

    if (!savedLabel) {
      await fs.promises.unlink(req.file.path).catch(() => undefined);

      return res.status(404).json({
        error: 'Barcode label record not found.',
      });
    }

    console.log('SAVED DATABASE RECORD:', savedLabel._id);
    console.log('================================');

    return res.status(200).json({
      message: 'Product image submitted successfully.',
      image: {
        id: savedLabel._id,
        barcodeGenerated: savedLabel.barcodeGenerated,
        itemCode: savedLabel.itemCode,
        imageUrl: savedLabel.imageUrl,
        filePath: savedLabel.filePath,
        mimeType: savedLabel.mimeType,
        originalName: savedLabel.originalName,
        updatedAt: savedLabel.updatedAt,
      },
    });
  } catch (err) {
    console.error('PRODUCT IMAGE ERROR:', err);

    if (uploadedFile?.path) {
      await fs.promises.unlink(uploadedFile.path).catch(() => undefined);
    }

    return next(err);
  }
}

module.exports = { getAllData, getByBarcode, saveProductImage };
