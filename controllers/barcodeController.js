// const mongoose = require('mongoose');
// const fs = require('fs');
// const path = require('path');
// const BarcodeLabel = require('../models/BarcodeLabel');
// const Grc = require('../models/Grc');
// const Item = require('../models/Item');
// const r2 = require('../lib/r2Storage');

// /* ==========================================================================
//    CLOUDFLARE R2 IMAGE STORAGE (19-12-2026)
//    multer still writes the upload to uploads/itemsbarcodeimage first. It is
//    then copied to R2 under the barcode's folder (images/7A/7A1000.jpg, or
//    images/ecom/7A/7A1000_<n>.jpg for e-com) and the local copy removed.
//    If R2 is not configured or refuses the upload, the local file is kept and
//    used exactly as before - an upload never fails because of R2.
//    ========================================================================== */
// function namingBarcodeOf(label, fallback) {
//   return String(label?.barcodeNo || label?.oldBarcode || fallback || label?.itemCode || '').trim();
// }

// /* Image kept on the server: rename multer's random file to the barcode name
//    (12A1000.jpg, or 12A1000_<n>.jpg for e-com) - the same name R2 would use. */
// async function keepLocal(req, key) {
//   const local = {
//     filePath: `/uploads/itemsbarcodeimage/${req.file.filename}`,
//     imageUrl: `${req.protocol}://${req.get('host')}/uploads/itemsbarcodeimage/${req.file.filename}`,
//     storage: 'local',
//   };
//   if (!key) return local;
//   try {
//     const name = path.basename(key);
//     await fs.promises.rename(req.file.path, path.join(path.dirname(req.file.path), name));
//     return {
//       filePath: `/uploads/itemsbarcodeimage/${name}`,
//       imageUrl: `${req.protocol}://${req.get('host')}/uploads/itemsbarcodeimage/${name}?v=${Date.now()}`,
//       storage: 'local',
//     };
//   } catch (err) {
//     console.error('[upload] could not rename image to barcode name:', err?.message || err);
//     return local;
//   }
// }

// async function storeUpload(req, key) {
//   if (!key || !r2.r2Configured()) return keepLocal(req, key);
//   try {
//     const buffer = await fs.promises.readFile(req.file.path);
//     const stored = await r2.putImage(key, buffer, req.file.mimetype);
//     await fs.promises.unlink(req.file.path).catch(() => undefined);
//     return { ...stored, storage: 'r2' };
//   } catch (err) {
//     console.error('[r2] upload failed, image kept on the server instead:', err?.name || '', err?.message || err);
//     return keepLocal(req, key);
//   }
// }

// function buildScopeFilter(query) {
//   const filter = {};
//   const { businessId, locationId, finYear } = query;

//   if (businessId) filter.businessId = String(businessId);
//   if (locationId) filter.locationId = String(locationId);
//   if (finYear) filter.finYear = String(finYear);

//   return filter;
// }

// /*
//  * GET /api/barcode/:barcode
//  *
//  * Looks up a scanned barcode in the SAME MongoDB database the Retail ERP
//  * writes to. Primary match is against `barcodeGenerated` (the actual
//  * physical/scannable CODE128 value printed on the label). Falls back to
//  * `oldBarcode` (the supplier-provided barcode captured at entry) so items
//  * that were labelled before the ERP's own numbering was generated still
//  * resolve.
//  *
//  * Returns the complete BarcodeLabel document, plus enriched item and GRC data.
//  */
// async function getByBarcode(req, res, next) {
//   try {
//     const raw = req.params.barcode;
//     const barcode = typeof raw === 'string' ? raw.trim() : '';

//     if (!barcode) {
//       return res.status(400).json({ error: 'A barcode value is required.' });
//     }

//     const scopeFilter = buildScopeFilter(req.query);
//     const escapedBarcode = barcode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
//     const barcodeRegex = new RegExp(`^\\s*${escapedBarcode}\\s*$`, 'i');
//     // The ERP stores the composed reference with spaces ("G1339 * 05395 * 1 * 34")
//     // but prints it without ("G1339*05395*1*34"): allow any spaces around '*'.
//     const composedRegex = new RegExp(
//       `^\\s*${escapedBarcode.replace(/\s*\\\*\s*/g, '\\s*\\*\\s*')}\\s*$`,
//       'i'
//     );

//     // barcodeNo is the unit's own number (e.g. "12A1000") - what new ERP
//     // labels encode in the barcode (15-12-2026).
//     const label = await BarcodeLabel.findOne({
//       ...scopeFilter,
//       $or: [
//         { barcodeNo: barcodeRegex },
//         { barcodeGenerated: barcodeRegex },
//         { barcodeGenerated: composedRegex },
//         { oldBarcode: barcodeRegex },
//         { itemCode: barcodeRegex },
//       ],
//     }).lean();

//     if (!label) {
//       return res.status(404).json({ error: 'No item found for this barcode.' });
//     }

//     // Enrich with the Item master (name/description/image) via itemCode,
//     // and the parent GRC (grcNumber/grcDate) via grcId - both best-effort,
//     // read-only lookups. Missing either one still lets the label details
//     // through, since BarcodeLabel already carries most identifying fields.
//     const itemLookup =
//       label.itemCode &&
//       Item.findOne({
//         itemCode: label.itemCode,
//         ...(label.businessId && mongoose.isValidObjectId(label.businessId)
//           ? { businessId: label.businessId }
//           : {}),
//       }).lean();

//     const grcLookup =
//       label.grcId && mongoose.isValidObjectId(label.grcId) ? Grc.findById(label.grcId).lean() : null;

//     const [item, grc] = await Promise.all([itemLookup || null, grcLookup]);

//     const responseBody = {
//       ...label,
//       barcode: label.barcodeNo || label.barcodeGenerated || label.oldBarcode || barcode,
//       itemCode: label.itemCode || '',
//       itemName: item?.name || '',
//       itemDescription: item?.description || '',
//       itemImage: label.imageUrl || item?.image || '',
//       supplierDescription: label.supplierDescription || '',
//       printDescription: label.printDescription || '',
//       batchNumber: label.batchUnique || '',
//       billSlNo: label.billSlNo || '',
//       qty: label.qty || '',
//       uom: label.uom || '',
//       hsn: label.hsn || '',
//       gst: label.gst || '',
//       silkMark: label.silkMark || '',
//       grcNumber: grc?.grcNumber || '',
//       grcDate: grc?.grcDate || null,
//       // all product photos + which one is primary (15-12-2026)
//       ...imagesPayload(label),
//       // e-com photos (19-12-2026) - extra data only, staff fields unchanged
//       ...ecomImagesPayload(label),
//     };

//     return res.status(200).json({
//       item: responseBody,
//       data: {
//         barcodeLabel: label,
//         item: item || null,
//         grc: grc || null,
//       },
//     });
//   } catch (err) {
//     return next(err);
//   }
// }

// async function getAllData(req, res, next) {
//   try {
//     const scopeFilter = buildScopeFilter(req.query);
//     const previewLimit = Math.min(Math.max(Number(req.query.limit) || 25, 1), 100);
//     const [grcs, barcodeLabels, items] = await Promise.all([
//       Grc.find(scopeFilter).sort({ updatedAt: -1 }).limit(previewLimit).lean(),
//       BarcodeLabel.find(scopeFilter).sort({ updatedAt: -1 }).limit(previewLimit).lean(),
//       Item.find(req.query.businessId ? { businessId: String(req.query.businessId) } : {})
//         .sort({ updatedAt: -1 })
//         .limit(previewLimit)
//         .lean(),
//     ]);

//     return res.status(200).json({ grcs, barcodeLabels, items });
//   } catch (err) {
//     return next(err);
//   }
// }

// // async function saveProductImage(req, res, next) {
// //   let uploadedFile;

// //   try {
// //     console.log('\n========== PRODUCT IMAGE UPLOAD ==========');
// //     console.log('BODY:', req.body);
// //     console.log('FILE:', req.file);

// //     const barcodeGenerated = String(req.body.barcodeGenerated || '').trim();
// //     const itemCode = String(req.body.itemCode || '').trim();

// //     console.log('BARCODE RECEIVED:', JSON.stringify(barcodeGenerated));
// //     console.log('ITEM CODE RECEIVED:', JSON.stringify(itemCode));

// //     if (!barcodeGenerated) {
// //       return res.status(400).json({
// //         error: 'barcodeGenerated is required.',
// //       });
// //     }

// //     if (!req.file) {
// //       return res.status(400).json({
// //         error: 'Product image is required.',
// //       });
// //     }

// //     uploadedFile = req.file;

// //     const imageUrl =
// //       `${req.protocol}://${req.get('host')}` +
// //       `/uploads/itemsbarcodeimage/${req.file.filename}`;

// //     const relativeFilePath =
// //       `/uploads/itemsbarcodeimage/${req.file.filename}`;

// //     console.log('IMAGE URL:', imageUrl);
// //     console.log('RELATIVE FILE PATH:', relativeFilePath);

// //     // Escape special regex characters in barcode.
// //     const escapedBarcode = barcodeGenerated.replace(
// //       /[.*+?^${}()|[\]\\]/g,
// //       '\\$&'
// //     );

// //     // Exact barcode match, ignoring case and accidental whitespace.
// //     const barcodeRegex = new RegExp(
// //       `^\\s*${escapedBarcode}\\s*$`,
// //       'i'
// //     );

// //     const existingLabel = await BarcodeLabel.findOne({
// //       $or: [
// //         { barcodeGenerated: barcodeRegex },
// //         { oldBarcode: barcodeRegex },
// //       ],
// //     }).lean();

// //     console.log('EXISTING LABEL FOUND:', existingLabel);

// //     if (!existingLabel) {
// //       console.log('❌ NO BARCODE LABEL FOUND');

// //       await fs.promises.unlink(req.file.path).catch(() => undefined);

// //       return res.status(404).json({
// //         error: `No BarcodeLabel found for barcode: ${barcodeGenerated}`,
// //       });
// //     }

// //     const savedLabel = await BarcodeLabel.findByIdAndUpdate(
// //       existingLabel._id,
// //       {
// //         $set: {
// //           ...(itemCode ? { itemCode } : {}),
// //           imageUrl: imageUrl,
// //           filePath: relativeFilePath,
// //           mimeType: req.file.mimetype || 'image/jpeg',
// //           originalName: req.file.originalname || req.file.filename,
// //         },
// //       },
// //       {
// //         new: true,
// //         runValidators: true,
// //       }
// //     ).lean();

// //     console.log('========== SAVED LABEL ==========');
// //     console.log({
// //       id: savedLabel._id,
// //       barcodeGenerated: savedLabel.barcodeGenerated,
// //       oldBarcode: savedLabel.oldBarcode,
// //       itemCode: savedLabel.itemCode,
// //       imageUrl: savedLabel.imageUrl,
// //       filePath: savedLabel.filePath,
// //       mimeType: savedLabel.mimeType,
// //       originalName: savedLabel.originalName,
// //     });
// //     console.log('================================\n');

// //     return res.status(200).json({
// //       message: 'Product image submitted successfully.',
// //       image: {
// //         id: savedLabel._id,
// //         barcodeGenerated: savedLabel.barcodeGenerated,
// //         itemCode: savedLabel.itemCode,
// //         imageUrl: savedLabel.imageUrl,
// //         filePath: savedLabel.filePath,
// //         mimeType: savedLabel.mimeType,
// //         originalName: savedLabel.originalName,
// //         createdAt: savedLabel.updatedAt,
// //       },
// //     });
// //   } catch (err) {
// //     console.error('❌ PRODUCT IMAGE UPLOAD ERROR:', err);

// //     if (uploadedFile?.path) {
// //       await fs.promises.unlink(uploadedFile.path).catch(() => undefined);
// //     }

// //     return next(err);
// //   }
// // }


// async function saveProductImage(req, res, next) {
//   let uploadedFile;

//   try {
//     const barcodeLabelId = String(req.body.barcodeLabelId || '').trim();
//     const barcodeGenerated = String(req.body.barcodeGenerated || '').trim();
//     const itemCode = String(req.body.itemCode || '').trim();

//     if (!barcodeLabelId) {
//       return res.status(400).json({
//         error: 'barcodeLabelId is required.',
//       });
//     }

//     if (!mongoose.isValidObjectId(barcodeLabelId)) {
//       return res.status(400).json({
//         error: 'Invalid barcodeLabelId.',
//       });
//     }

//     if (!req.file) {
//       return res.status(400).json({
//         error: 'Product image is required.',
//       });
//     }

//     uploadedFile = req.file;

//     /* R2: images/<prefix>/<barcode>.jpg (19-12-2026); local file if R2 fails */
//     const namingLabel = await BarcodeLabel.findById(barcodeLabelId).select('barcodeNo oldBarcode itemCode').lean();
//     const namingCode = namingBarcodeOf(namingLabel, barcodeGenerated);
//     const stored = await storeUpload(req, namingCode ? r2.staffImageKey(namingCode, req.file.mimetype) : '');
//     if (stored.storage === 'r2') uploadedFile = null;
//     const { imageUrl, filePath } = stored;

//     console.log('========== IMAGE UPDATE ==========');
//     console.log('BARCODE LABEL ID:', barcodeLabelId);
//     console.log('BARCODE:', barcodeGenerated);
//     console.log('IMAGE URL:', imageUrl);

//     const savedLabel = await BarcodeLabel.findByIdAndUpdate(
//       barcodeLabelId,
//       {
//         $set: {
//           ...(itemCode ? { itemCode } : {}),
//           imageUrl,
//           filePath,
//           mimeType: req.file.mimetype || 'image/jpeg',
//           originalName: req.file.originalname || req.file.filename,
//         },
//       },
//       {
//         new: true,
//         runValidators: true,
//       }
//     ).lean();

//     if (!savedLabel) {
//       if (uploadedFile?.path) await fs.promises.unlink(uploadedFile.path).catch(() => undefined);

//       return res.status(404).json({
//         error: 'Barcode label record not found.',
//       });
//     }

//     console.log('SAVED DATABASE RECORD:', savedLabel._id);
//     console.log('================================');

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
//         updatedAt: savedLabel.updatedAt,
//       },
//     });
//   } catch (err) {
//     console.error('PRODUCT IMAGE ERROR:', err);

//     if (uploadedFile?.path) {
//       await fs.promises.unlink(uploadedFile.path).catch(() => undefined);
//     }

//     return next(err);
//   }
// }

// /* ------------------------------------------------------------------------
//  * Multiple product images (user, 15-12-2026)
//  *
//  * Up to MAX_PRODUCT_IMAGES photos per barcode, kept in barcodeLabel.images.
//  * The PRIMARY photo is also copied into barcodeLabel.imageUrl / filePath /
//  * mimeType / originalName - the fields the ERP and e-commerce already read -
//  * so they keep showing the primary image with no change on their side.
//  * A label that only has the old single imageUrl is shown as a one-image
//  * list, and is turned into a real list on its first write.
//  * Removing an image only takes it off the list; the file stays on disk
//  * because ERP / e-commerce may still point at it.
//  * --------------------------------------------------------------------- */
// const MAX_PRODUCT_IMAGES = 5;
// const LEGACY_IMAGE_ID = 'legacy';

// function imageListOf(label) {
//   const list = Array.isArray(label?.images) ? label.images.filter((img) => img && img.imageUrl) : [];
//   if (!list.length && label?.imageUrl) {
//     return [{
//       _id: LEGACY_IMAGE_ID,
//       imageUrl: label.imageUrl,
//       filePath: label.filePath || '',
//       mimeType: label.mimeType || 'image/jpeg',
//       originalName: label.originalName || '',
//       uploadedAt: label.updatedAt || null,
//     }];
//   }
//   return list;
// }

// function imagesPayload(label) {
//   const primaryUrl = label?.imageUrl || '';
//   return {
//     images: imageListOf(label).map((img) => ({
//       id: String(img._id),
//       imageUrl: img.imageUrl,
//       filePath: img.filePath || '',
//       isPrimary: Boolean(primaryUrl) && img.imageUrl === primaryUrl,
//       uploadedAt: img.uploadedAt || null,
//     })),
//     primaryImageUrl: primaryUrl,
//     maxImages: MAX_PRODUCT_IMAGES,
//   };
// }

// const primaryFields = (img) => ({
//   imageUrl: img?.imageUrl || '',
//   filePath: img?.filePath || '',
//   mimeType: img?.mimeType || 'image/jpeg',
//   originalName: img?.originalName || '',
// });

// /* Load the label; if it still has only the old single imageUrl, store that
//    as the first entry of images so it gets a real id. */
// async function loadLabelWithImages(barcodeLabelId) {
//   const label = await BarcodeLabel.findById(barcodeLabelId).lean();
//   if (!label) return null;
//   const hasList = Array.isArray(label.images) && label.images.some((img) => img && img.imageUrl);
//   if (hasList || !label.imageUrl) return label;
//   return BarcodeLabel.findByIdAndUpdate(
//     barcodeLabelId,
//     {
//       $set: {
//         images: [{
//           _id: new mongoose.Types.ObjectId(),
//           ...primaryFields(label),
//           uploadedAt: label.updatedAt || new Date(),
//         }],
//       },
//     },
//     { new: true }
//   ).lean();
// }

// function findImage(label, imageId) {
//   const list = imageListOf(label);
//   if (imageId === LEGACY_IMAGE_ID) return list.find((img) => img.imageUrl === label.imageUrl) || null;
//   return list.find((img) => String(img._id) === imageId) || null;
// }

// function readLabelAndImageIds(req, res) {
//   const barcodeLabelId = String(req.body?.barcodeLabelId || '').trim();
//   const imageId = String(req.body?.imageId || '').trim();
//   if (!barcodeLabelId || !mongoose.isValidObjectId(barcodeLabelId)) {
//     res.status(400).json({ error: 'A valid barcodeLabelId is required.' });
//     return null;
//   }
//   if (!imageId) {
//     res.status(400).json({ error: 'imageId is required.' });
//     return null;
//   }
//   return { barcodeLabelId, imageId };
// }

// /* POST /api/barcode/images  (multipart: image, barcodeLabelId, itemCode?, makePrimary?)
//    Adds ONE photo to the barcode's list. The app sends several photos one
//    after another. makePrimary "true" (or no primary yet) makes it primary. */
// async function addProductImage(req, res, next) {
//   const removeUpload = () => (req.file?.path ? fs.promises.unlink(req.file.path).catch(() => undefined) : undefined);
//   try {
//     const barcodeLabelId = String(req.body.barcodeLabelId || '').trim();
//     const itemCode = String(req.body.itemCode || '').trim();
//     const makePrimary = String(req.body.makePrimary || '').toLowerCase() === 'true';

//     if (!barcodeLabelId || !mongoose.isValidObjectId(barcodeLabelId)) {
//       await removeUpload();
//       return res.status(400).json({ error: 'A valid barcodeLabelId is required.' });
//     }
//     if (!req.file) {
//       return res.status(400).json({ error: 'Product image is required.' });
//     }

//     const label = await loadLabelWithImages(barcodeLabelId);
//     if (!label) {
//       await removeUpload();
//       return res.status(404).json({ error: 'Barcode label record not found.' });
//     }
//     if (imageListOf(label).length >= MAX_PRODUCT_IMAGES) {
//       await removeUpload();
//       return res.status(400).json({ error: `Only ${MAX_PRODUCT_IMAGES} images are allowed per product. Remove one first.` });
//     }

//     /* R2: images/<prefix>/<barcode>.jpg - a new staff photo overwrites it
//        (19-12-2026); the local file is kept if R2 fails */
//     const namingCode = namingBarcodeOf(label, itemCode);
//     const stored = await storeUpload(req, namingCode ? r2.staffImageKey(namingCode, req.file.mimetype) : '');
//     const image = {
//       _id: new mongoose.Types.ObjectId(),
//       imageUrl: stored.imageUrl,
//       filePath: stored.filePath,
//       mimeType: req.file.mimetype || 'image/jpeg',
//       originalName: req.file.originalname || req.file.filename,
//       uploadedAt: new Date(),
//     };

//     const setPrimary = makePrimary || !label.imageUrl;
//     /* the size guard keeps two quick uploads from going past the limit */
//     const saved = await BarcodeLabel.findOneAndUpdate(
//       { _id: barcodeLabelId, [`images.${MAX_PRODUCT_IMAGES - 1}`]: { $exists: false } },
//       {
//         $push: { images: image },
//         $set: {
//           ...(itemCode ? { itemCode } : {}),
//           ...(setPrimary ? primaryFields(image) : {}),
//         },
//       },
//       { new: true }
//     ).lean();

//     if (!saved) {
//       await removeUpload();
//       return res.status(400).json({ error: `Only ${MAX_PRODUCT_IMAGES} images are allowed per product. Remove one first.` });
//     }

//     return res.status(200).json({ message: 'Product image saved.', addedImageId: String(image._id), ...imagesPayload(saved) });
//   } catch (err) {
//     await removeUpload();
//     return next(err);
//   }
// }

// /* POST /api/barcode/images/primary  { barcodeLabelId, imageId } */
// async function setPrimaryProductImage(req, res, next) {
//   try {
//     const ids = readLabelAndImageIds(req, res);
//     if (!ids) return undefined;
//     const label = await loadLabelWithImages(ids.barcodeLabelId);
//     if (!label) return res.status(404).json({ error: 'Barcode label record not found.' });
//     const image = findImage(label, ids.imageId);
//     if (!image) return res.status(404).json({ error: 'Image not found on this product.' });

//     const saved = await BarcodeLabel.findByIdAndUpdate(
//       ids.barcodeLabelId,
//       { $set: primaryFields(image) },
//       { new: true }
//     ).lean();
//     return res.status(200).json({ message: 'Primary image updated.', ...imagesPayload(saved) });
//   } catch (err) {
//     return next(err);
//   }
// }

// /* POST /api/barcode/images/delete  { barcodeLabelId, imageId }
//    Takes the photo off the list. When it was the primary, the next photo
//    becomes primary; with none left the primary fields are cleared. */
// async function deleteProductImage(req, res, next) {
//   try {
//     const ids = readLabelAndImageIds(req, res);
//     if (!ids) return undefined;
//     const label = await loadLabelWithImages(ids.barcodeLabelId);
//     if (!label) return res.status(404).json({ error: 'Barcode label record not found.' });
//     const image = findImage(label, ids.imageId);
//     if (!image) return res.status(404).json({ error: 'Image not found on this product.' });

//     const remaining = imageListOf(label).filter((img) => String(img._id) !== String(image._id));
//     const wasPrimary = image.imageUrl === label.imageUrl;
//     const update = { $pull: { images: { _id: image._id } } };
//     if (wasPrimary) update.$set = primaryFields(remaining[0] || null);

//     const saved = await BarcodeLabel.findByIdAndUpdate(ids.barcodeLabelId, update, { new: true }).lean();
//     return res.status(200).json({ message: 'Image removed.', ...imagesPayload(saved) });
//   } catch (err) {
//     return next(err);
//   }
// }

// /* ==========================================================================
//    E-COM IMAGES (19-12-2026) - from the app's E-com Login.
//    Stored in barcodeLabel.ecomImages, marked source 'ecom', up to
//    MAX_ECOM_IMAGES per barcode. Only ever ADDED: no replace, no delete, and
//    the primary imageUrl / staff `images` are never touched.
//    ========================================================================== */
// const MAX_ECOM_IMAGES = 6;

// function ecomImagesPayload(label) {
//   const list = Array.isArray(label?.ecomImages) ? label.ecomImages : [];
//   return {
//     ecomImages: list.map((img) => ({
//       id: String(img._id || ''),
//       imageUrl: img.imageUrl || '',
//       filePath: img.filePath || '',
//       source: img.source || 'ecom',
//       uploadedBy: img.uploadedBy || '',
//       uploadedAt: img.uploadedAt || null,
//     })),
//     maxEcomImages: MAX_ECOM_IMAGES,
//   };
// }

// /* POST /api/barcode/ecom-images  (multipart: image, barcodeLabelId,
//    uploadedById?, uploadedBy?) - adds ONE e-com photo. */
// async function addEcomProductImage(req, res, next) {
//   const removeUpload = () => (req.file?.path ? fs.promises.unlink(req.file.path).catch(() => undefined) : undefined);
//   try {
//     const barcodeLabelId = String(req.body.barcodeLabelId || '').trim();
//     if (!barcodeLabelId || !mongoose.isValidObjectId(barcodeLabelId)) {
//       await removeUpload();
//       return res.status(400).json({ error: 'A valid barcodeLabelId is required.' });
//     }
//     if (!req.file) {
//       return res.status(400).json({ error: 'Product image is required.' });
//     }

//     const label = await BarcodeLabel.findById(barcodeLabelId).select('barcodeNo oldBarcode itemCode ecomImages').lean();
//     if (!label) {
//       await removeUpload();
//       return res.status(404).json({ error: 'Barcode label record not found.' });
//     }
//     const slot = (Array.isArray(label.ecomImages) ? label.ecomImages.length : 0) + 1;
//     if (slot > MAX_ECOM_IMAGES) {
//       await removeUpload();
//       return res.status(400).json({ error: `Only ${MAX_ECOM_IMAGES} e-com images are allowed per product.` });
//     }

//     const image = {
//       _id: new mongoose.Types.ObjectId(),
//       imageUrl: `${req.protocol}://${req.get('host')}/uploads/itemsbarcodeimage/${req.file.filename}`,
//       filePath: `/uploads/itemsbarcodeimage/${req.file.filename}`,
//       mimeType: req.file.mimetype || 'image/jpeg',
//       originalName: req.file.originalname || req.file.filename,
//       uploadedAt: new Date(),
//       source: 'ecom',
//       uploadedById: String(req.body.uploadedById || '').slice(0, 64),
//       uploadedBy: String(req.body.uploadedBy || '').slice(0, 120),
//     };

//     /* RESERVE the slot first: the guard on exactly this slot means two quick
//        uploads can never get the same number (so never the same R2 file) */
//     let saved = await BarcodeLabel.findOneAndUpdate(
//       { _id: barcodeLabelId, [`ecomImages.${slot - 1}`]: { $exists: false } },
//       { $push: { ecomImages: image } },
//       { new: true }
//     ).lean();

//     if (!saved) {
//       await removeUpload();
//       return res.status(409).json({ error: 'Another e-com photo was saved at the same moment. Please try again.' });
//     }

//     /* then store the file: images/ecom/<prefix>/<barcode>_<slot>.jpg on R2
//        (19-12-2026); if R2 fails the reserved entry keeps the local file */
//     const namingCode = namingBarcodeOf(label, '');
//     const stored = await storeUpload(req, namingCode ? r2.ecomImageKey(namingCode, slot, req.file.mimetype) : '');
//     if (stored.storage === 'r2') {
//       saved = await BarcodeLabel.findOneAndUpdate(
//         { _id: barcodeLabelId, 'ecomImages._id': image._id },
//         { $set: { 'ecomImages.$.imageUrl': stored.imageUrl, 'ecomImages.$.filePath': stored.filePath } },
//         { new: true }
//       ).lean() || saved;
//     }

//     return res.status(200).json({ message: 'E-com image saved.', addedImageId: String(image._id), ...ecomImagesPayload(saved) });
//   } catch (err) {
//     await removeUpload();
//     return next(err);
//   }
// }

// module.exports = {
//   addEcomProductImage,
//   ecomImagesPayload,
//   getAllData,
//   getByBarcode,
//   saveProductImage,
//   addProductImage,
//   setPrimaryProductImage,
//   deleteProductImage,
//   imagesPayload,
// };









const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const BarcodeLabel = require('../models/BarcodeLabel');
const Grc = require('../models/Grc');
const Item = require('../models/Item');
const r2 = require('../lib/r2Storage');

/* ==========================================================================
   CLOUDFLARE R2 IMAGE STORAGE (19-12-2026)
   multer still writes the upload to uploads/itemsbarcodeimage first. It is
   then copied to R2 under the barcode's folder (images/7A/7A1000.jpg, or
   images/7A/7A1000_<n>.jpg for e-com - same folder since 31-12-2026, was
   images/ecom/7A/...) and the local copy removed.
   If R2 is not configured or refuses the upload, the local file is kept and
   used exactly as before - an upload never fails because of R2.
   ========================================================================== */
function namingBarcodeOf(label, fallback) {
  return String(label?.barcodeNo || label?.oldBarcode || fallback || label?.itemCode || '').trim();
}

/* Image kept on the server: rename multer's random file to the barcode name
   (12A1000.jpg, or 12A1000_<n>.jpg for e-com) - the same name R2 would use. */
async function keepLocal(req, key) {
  const local = {
    filePath: `/uploads/itemsbarcodeimage/${req.file.filename}`,
    imageUrl: `${req.protocol}://${req.get('host')}/uploads/itemsbarcodeimage/${req.file.filename}`,
    storage: 'local',
  };
  if (!key) return local;
  try {
    const name = path.basename(key);
    await fs.promises.rename(req.file.path, path.join(path.dirname(req.file.path), name));
    return {
      filePath: `/uploads/itemsbarcodeimage/${name}`,
      imageUrl: `${req.protocol}://${req.get('host')}/uploads/itemsbarcodeimage/${name}?v=${Date.now()}`,
      storage: 'local',
    };
  } catch (err) {
    console.error('[upload] could not rename image to barcode name:', err?.message || err);
    return local;
  }
}

async function storeUpload(req, key) {
  if (!key || !r2.r2Configured()) return keepLocal(req, key);
  try {
    const buffer = await fs.promises.readFile(req.file.path);
    const stored = await r2.putImage(key, buffer, req.file.mimetype);
    await fs.promises.unlink(req.file.path).catch(() => undefined);
    return { ...stored, storage: 'r2' };
  } catch (err) {
    console.error('[r2] upload failed, image kept on the server instead:', err?.name || '', err?.message || err);
    return keepLocal(req, key);
  }
}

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

    if (!barcode) {
      return res.status(400).json({ error: 'A barcode value is required.' });
    }

    const scopeFilter = buildScopeFilter(req.query);
    const escapedBarcode = barcode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const barcodeRegex = new RegExp(`^\\s*${escapedBarcode}\\s*$`, 'i');
    // The ERP stores the composed reference with spaces ("G1339 * 05395 * 1 * 34")
    // but prints it without ("G1339*05395*1*34"): allow any spaces around '*'.
    const composedRegex = new RegExp(
      `^\\s*${escapedBarcode.replace(/\s*\\\*\s*/g, '\\s*\\*\\s*')}\\s*$`,
      'i'
    );

    // barcodeNo is the unit's own number (e.g. "12A1000") - what new ERP
    // labels encode in the barcode (15-12-2026).
    const label = await BarcodeLabel.findOne({
      ...scopeFilter,
      $or: [
        { barcodeNo: barcodeRegex },
        { barcodeGenerated: barcodeRegex },
        { barcodeGenerated: composedRegex },
        { oldBarcode: barcodeRegex },
        { itemCode: barcodeRegex },
      ],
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
      ...label,
      barcode: label.barcodeNo || label.barcodeGenerated || label.oldBarcode || barcode,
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
      // all product photos + which one is primary (15-12-2026)
      ...imagesPayload(label),
      // e-com photos (19-12-2026) - extra data only, staff fields unchanged
      ...ecomImagesPayload(label),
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

    /* R2: images/<prefix>/<barcode>.jpg (19-12-2026); local file if R2 fails */
    const namingLabel = await BarcodeLabel.findById(barcodeLabelId).select('barcodeNo oldBarcode itemCode').lean();
    const namingCode = namingBarcodeOf(namingLabel, barcodeGenerated);
    const stored = await storeUpload(req, namingCode ? r2.staffImageKey(namingCode, req.file.mimetype) : '');
    if (stored.storage === 'r2') uploadedFile = null;
    const { imageUrl, filePath } = stored;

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
      if (uploadedFile?.path) await fs.promises.unlink(uploadedFile.path).catch(() => undefined);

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

/* ------------------------------------------------------------------------
 * Multiple product images (user, 15-12-2026)
 *
 * Up to MAX_PRODUCT_IMAGES photos per barcode, kept in barcodeLabel.images.
 * The PRIMARY photo is also copied into barcodeLabel.imageUrl / filePath /
 * mimeType / originalName - the fields the ERP and e-commerce already read -
 * so they keep showing the primary image with no change on their side.
 * A label that only has the old single imageUrl is shown as a one-image
 * list, and is turned into a real list on its first write.
 * Removing an image only takes it off the list; the file stays on disk
 * because ERP / e-commerce may still point at it.
 * --------------------------------------------------------------------- */
const MAX_PRODUCT_IMAGES = 5;
const LEGACY_IMAGE_ID = 'legacy';

function imageListOf(label) {
  const list = Array.isArray(label?.images) ? label.images.filter((img) => img && img.imageUrl) : [];
  if (!list.length && label?.imageUrl) {
    return [{
      _id: LEGACY_IMAGE_ID,
      imageUrl: label.imageUrl,
      filePath: label.filePath || '',
      mimeType: label.mimeType || 'image/jpeg',
      originalName: label.originalName || '',
      uploadedAt: label.updatedAt || null,
    }];
  }
  return list;
}

function imagesPayload(label) {
  const primaryUrl = label?.imageUrl || '';
  return {
    images: imageListOf(label).map((img) => ({
      id: String(img._id),
      imageUrl: img.imageUrl,
      filePath: img.filePath || '',
      isPrimary: Boolean(primaryUrl) && img.imageUrl === primaryUrl,
      uploadedAt: img.uploadedAt || null,
    })),
    primaryImageUrl: primaryUrl,
    maxImages: MAX_PRODUCT_IMAGES,
  };
}

const primaryFields = (img) => ({
  imageUrl: img?.imageUrl || '',
  filePath: img?.filePath || '',
  mimeType: img?.mimeType || 'image/jpeg',
  originalName: img?.originalName || '',
});

/* Load the label; if it still has only the old single imageUrl, store that
   as the first entry of images so it gets a real id. */
async function loadLabelWithImages(barcodeLabelId) {
  const label = await BarcodeLabel.findById(barcodeLabelId).lean();
  if (!label) return null;
  const hasList = Array.isArray(label.images) && label.images.some((img) => img && img.imageUrl);
  if (hasList || !label.imageUrl) return label;
  return BarcodeLabel.findByIdAndUpdate(
    barcodeLabelId,
    {
      $set: {
        images: [{
          _id: new mongoose.Types.ObjectId(),
          ...primaryFields(label),
          uploadedAt: label.updatedAt || new Date(),
        }],
      },
    },
    { new: true }
  ).lean();
}

function findImage(label, imageId) {
  const list = imageListOf(label);
  if (imageId === LEGACY_IMAGE_ID) return list.find((img) => img.imageUrl === label.imageUrl) || null;
  return list.find((img) => String(img._id) === imageId) || null;
}

function readLabelAndImageIds(req, res) {
  const barcodeLabelId = String(req.body?.barcodeLabelId || '').trim();
  const imageId = String(req.body?.imageId || '').trim();
  if (!barcodeLabelId || !mongoose.isValidObjectId(barcodeLabelId)) {
    res.status(400).json({ error: 'A valid barcodeLabelId is required.' });
    return null;
  }
  if (!imageId) {
    res.status(400).json({ error: 'imageId is required.' });
    return null;
  }
  return { barcodeLabelId, imageId };
}

/* POST /api/barcode/images  (multipart: image, barcodeLabelId, itemCode?, makePrimary?)
   Adds ONE photo to the barcode's list. The app sends several photos one
   after another. makePrimary "true" (or no primary yet) makes it primary. */
async function addProductImage(req, res, next) {
  const removeUpload = () => (req.file?.path ? fs.promises.unlink(req.file.path).catch(() => undefined) : undefined);
  try {
    const barcodeLabelId = String(req.body.barcodeLabelId || '').trim();
    const itemCode = String(req.body.itemCode || '').trim();
    const makePrimary = String(req.body.makePrimary || '').toLowerCase() === 'true';

    if (!barcodeLabelId || !mongoose.isValidObjectId(barcodeLabelId)) {
      await removeUpload();
      return res.status(400).json({ error: 'A valid barcodeLabelId is required.' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Product image is required.' });
    }

    const label = await loadLabelWithImages(barcodeLabelId);
    if (!label) {
      await removeUpload();
      return res.status(404).json({ error: 'Barcode label record not found.' });
    }
    if (imageListOf(label).length >= MAX_PRODUCT_IMAGES) {
      await removeUpload();
      return res.status(400).json({ error: `Only ${MAX_PRODUCT_IMAGES} images are allowed per product. Remove one first.` });
    }

    /* R2: images/<prefix>/<barcode>.jpg - a new staff photo overwrites it
       (19-12-2026); the local file is kept if R2 fails */
    const namingCode = namingBarcodeOf(label, itemCode);
    const stored = await storeUpload(req, namingCode ? r2.staffImageKey(namingCode, req.file.mimetype) : '');
    const image = {
      _id: new mongoose.Types.ObjectId(),
      imageUrl: stored.imageUrl,
      filePath: stored.filePath,
      mimeType: req.file.mimetype || 'image/jpeg',
      originalName: req.file.originalname || req.file.filename,
      uploadedAt: new Date(),
    };

    const setPrimary = makePrimary || !label.imageUrl;
    /* the size guard keeps two quick uploads from going past the limit */
    const saved = await BarcodeLabel.findOneAndUpdate(
      { _id: barcodeLabelId, [`images.${MAX_PRODUCT_IMAGES - 1}`]: { $exists: false } },
      {
        $push: { images: image },
        $set: {
          ...(itemCode ? { itemCode } : {}),
          ...(setPrimary ? primaryFields(image) : {}),
        },
      },
      { new: true }
    ).lean();

    if (!saved) {
      await removeUpload();
      return res.status(400).json({ error: `Only ${MAX_PRODUCT_IMAGES} images are allowed per product. Remove one first.` });
    }

    return res.status(200).json({ message: 'Product image saved.', addedImageId: String(image._id), ...imagesPayload(saved) });
  } catch (err) {
    await removeUpload();
    return next(err);
  }
}

/* POST /api/barcode/images/primary  { barcodeLabelId, imageId } */
async function setPrimaryProductImage(req, res, next) {
  try {
    const ids = readLabelAndImageIds(req, res);
    if (!ids) return undefined;
    const label = await loadLabelWithImages(ids.barcodeLabelId);
    if (!label) return res.status(404).json({ error: 'Barcode label record not found.' });
    const image = findImage(label, ids.imageId);
    if (!image) return res.status(404).json({ error: 'Image not found on this product.' });

    const saved = await BarcodeLabel.findByIdAndUpdate(
      ids.barcodeLabelId,
      { $set: primaryFields(image) },
      { new: true }
    ).lean();
    return res.status(200).json({ message: 'Primary image updated.', ...imagesPayload(saved) });
  } catch (err) {
    return next(err);
  }
}

/* POST /api/barcode/images/delete  { barcodeLabelId, imageId }
   Takes the photo off the list. When it was the primary, the next photo
   becomes primary; with none left the primary fields are cleared. */
async function deleteProductImage(req, res, next) {
  try {
    const ids = readLabelAndImageIds(req, res);
    if (!ids) return undefined;
    const label = await loadLabelWithImages(ids.barcodeLabelId);
    if (!label) return res.status(404).json({ error: 'Barcode label record not found.' });
    const image = findImage(label, ids.imageId);
    if (!image) return res.status(404).json({ error: 'Image not found on this product.' });

    const remaining = imageListOf(label).filter((img) => String(img._id) !== String(image._id));
    const wasPrimary = image.imageUrl === label.imageUrl;
    const update = { $pull: { images: { _id: image._id } } };
    if (wasPrimary) update.$set = primaryFields(remaining[0] || null);

    const saved = await BarcodeLabel.findByIdAndUpdate(ids.barcodeLabelId, update, { new: true }).lean();
    /* also delete the photo's file from Cloudflare R2 (user, 31-12-2026) */
    const fileDeleted = await deleteR2FileOfRemovedImage(image);
    return res.status(200).json({ message: 'Image removed.', fileDeleted, ...imagesPayload(saved) });
  } catch (err) {
    return next(err);
  }
}

/* R2 key of a staff photo, or '' when it is not a file in our bucket:
   "/images/7A/7A2479.jpg" or "<IMAGE_BASE_URL>/images/7A/7A2479.jpg?v=..."
   -> "images/7A/7A2479.jpg". Local files (/uploads/...) give ''. */
function r2KeyOfImage(image) {
  const filePath = String(image?.filePath || '').trim();
  let key = '';
  if (filePath.startsWith('/images/')) {
    key = filePath.slice(1);
  } else {
    const base = String(process.env.IMAGE_BASE_URL || '').trim().replace(/\/+$/, '');
    const url = String(image?.imageUrl || '').trim().split('?')[0].split('#')[0];
    if (base && url.startsWith(`${base}/images/`)) key = url.slice(base.length + 1);
  }
  try { key = decodeURIComponent(key); } catch { /* keep as is */ }
  if (!/^images\/[^?#]+$/.test(key) || key.includes('..')) return '';
  /* e-com photos are never deleted: images/ecom/... or <barcode>_<n>.jpg */
  if (key.startsWith('images/ecom/') || /_\d+\.[a-z0-9]+$/i.test(key)) return '';
  return key;
}

/* STAFF PHOTO REMOVE -> DELETE THE R2 FILE (user, 31-12-2026)
   Runs after the photo is taken off the barcode record. The file is only
   deleted when no barcode label still points at it (this label's other
   photos / primary, or another label with the same barcode). A failed R2
   delete is logged and never fails the remove. Returns true when deleted. */
async function deleteR2FileOfRemovedImage(image) {
  const key = r2KeyOfImage(image);
  if (!key || !r2.r2Configured()) return false;
  try {
    const filePath = `/${key}`;
    const stillUsed = await BarcodeLabel.exists({
      $or: [{ filePath }, { 'images.filePath': filePath }, { 'ecomImages.filePath': filePath }],
    });
    if (stillUsed) return false;
    await r2.deleteImage(key);
    return true;
  } catch (err) {
    console.error('[r2] delete failed, photo removed from the record only:', key, err?.name || '', err?.message || err);
    return false;
  }
}

/* ==========================================================================
   E-COM IMAGES (19-12-2026) - from the app's E-com Login.
   Stored in barcodeLabel.ecomImages, marked source 'ecom', up to
   MAX_ECOM_IMAGES per barcode. Only ever ADDED: no replace, no delete, and
   the primary imageUrl / staff `images` are never touched.
   ========================================================================== */
const MAX_ECOM_IMAGES = 6;

function ecomImagesPayload(label) {
  const list = Array.isArray(label?.ecomImages) ? label.ecomImages : [];
  return {
    ecomImages: list.map((img) => ({
      id: String(img._id || ''),
      imageUrl: img.imageUrl || '',
      filePath: img.filePath || '',
      source: img.source || 'ecom',
      uploadedBy: img.uploadedBy || '',
      uploadedAt: img.uploadedAt || null,
    })),
    maxEcomImages: MAX_ECOM_IMAGES,
  };
}

/* POST /api/barcode/ecom-images  (multipart: image, barcodeLabelId,
   uploadedById?, uploadedBy?) - adds ONE e-com photo. */
async function addEcomProductImage(req, res, next) {
  const removeUpload = () => (req.file?.path ? fs.promises.unlink(req.file.path).catch(() => undefined) : undefined);
  try {
    const barcodeLabelId = String(req.body.barcodeLabelId || '').trim();
    if (!barcodeLabelId || !mongoose.isValidObjectId(barcodeLabelId)) {
      await removeUpload();
      return res.status(400).json({ error: 'A valid barcodeLabelId is required.' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Product image is required.' });
    }

    const label = await BarcodeLabel.findById(barcodeLabelId).select('barcodeNo oldBarcode itemCode ecomImages').lean();
    if (!label) {
      await removeUpload();
      return res.status(404).json({ error: 'Barcode label record not found.' });
    }
    const slot = (Array.isArray(label.ecomImages) ? label.ecomImages.length : 0) + 1;
    if (slot > MAX_ECOM_IMAGES) {
      await removeUpload();
      return res.status(400).json({ error: `Only ${MAX_ECOM_IMAGES} e-com images are allowed per product.` });
    }

    const image = {
      _id: new mongoose.Types.ObjectId(),
      imageUrl: `${req.protocol}://${req.get('host')}/uploads/itemsbarcodeimage/${req.file.filename}`,
      filePath: `/uploads/itemsbarcodeimage/${req.file.filename}`,
      mimeType: req.file.mimetype || 'image/jpeg',
      originalName: req.file.originalname || req.file.filename,
      uploadedAt: new Date(),
      source: 'ecom',
      uploadedById: String(req.body.uploadedById || '').slice(0, 64),
      uploadedBy: String(req.body.uploadedBy || '').slice(0, 120),
    };

    /* RESERVE the slot first: the guard on exactly this slot means two quick
       uploads can never get the same number (so never the same R2 file) */
    let saved = await BarcodeLabel.findOneAndUpdate(
      { _id: barcodeLabelId, [`ecomImages.${slot - 1}`]: { $exists: false } },
      { $push: { ecomImages: image } },
      { new: true }
    ).lean();

    if (!saved) {
      await removeUpload();
      return res.status(409).json({ error: 'Another e-com photo was saved at the same moment. Please try again.' });
    }

    /* then store the file: images/<prefix>/<barcode>_<slot>.jpg on R2 (31-12-2026; was images/ecom/<prefix>/...)
       (19-12-2026); if R2 fails the reserved entry keeps the local file */
    const namingCode = namingBarcodeOf(label, '');
    const stored = await storeUpload(req, namingCode ? r2.ecomImageKey(namingCode, slot, req.file.mimetype) : '');
    if (stored.storage === 'r2') {
      saved = await BarcodeLabel.findOneAndUpdate(
        { _id: barcodeLabelId, 'ecomImages._id': image._id },
        { $set: { 'ecomImages.$.imageUrl': stored.imageUrl, 'ecomImages.$.filePath': stored.filePath } },
        { new: true }
      ).lean() || saved;
    }

    return res.status(200).json({ message: 'E-com image saved.', addedImageId: String(image._id), ...ecomImagesPayload(saved) });
  } catch (err) {
    await removeUpload();
    return next(err);
  }
}

module.exports = {
  addEcomProductImage,
  ecomImagesPayload,
  getAllData,
  getByBarcode,
  saveProductImage,
  addProductImage,
  setPrimaryProductImage,
  deleteProductImage,
  imagesPayload,
};
