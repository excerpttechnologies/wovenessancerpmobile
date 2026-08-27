const mongoose = require('mongoose');
const Delivery = require('../models/Delivery');

function objectIdOrNull(value) {
  const stringValue = String(value || '').trim();
  return mongoose.isValidObjectId(stringValue) ? stringValue : null;
}

function numberOrZero(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function dateOrNull(value) {
  const stringValue = String(value || '').trim();
  if (!stringValue) return null;
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(stringValue);
  const date = match
    ? new Date(Number(match[3]), Number(match[1]) - 1, Number(match[2]))
    : new Date(stringValue);
  return Number.isNaN(date.getTime()) ? null : date;
}

async function findIdByName(collectionName, names) {
  const values = names.map((value) => String(value || '').trim()).filter(Boolean);
  if (!values.length) return null;
  const collection = mongoose.connection.collection(collectionName);
  const escaped = values.map((value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const document = await collection.findOne({
    $or: escaped.flatMap((value) => [
      { transporterName: { $regex: `^${value}$`, $options: 'i' } },
      { name: { $regex: `^${value}$`, $options: 'i' } },
      { firstName: { $regex: `^${value}$`, $options: 'i' } },
      { businessName: { $regex: `^${value}$`, $options: 'i' } },
    ]),
  });
  return document?._id || null;
}

async function nextTransactionNo(businessId, locationId, finYear) {
  const count = await Delivery.countDocuments({ businessId, locationId, finYear });
  return `LR/${finYear.slice(2, 4)}/${String(count + 1).padStart(3, '0')}`;
}

async function createGoodsReceived(req, res, next) {
  try {
    const body = req.body || {};
    const transactionDate = String(body.transactionDate || '').trim();
    const transporter = String(body.transporter || body.transporterName || '').trim();
    const lrNumber = String(body.lrNumber || '').trim();
    const supplier = String(body.supplier || body.supplierName || '').trim();

    if (!transactionDate || !transporter || !lrNumber || !supplier) {
      return res.status(400).json({
        error: 'transactionDate, transporter, lrNumber, and supplier are required.',
      });
    }

    const businessId = objectIdOrNull(body.businessId);
    const locationId = objectIdOrNull(body.locationId);
    const finYear = String(body.finYear || `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`);
    const transporterId = objectIdOrNull(body.transporterId) || await findIdByName('transporter', [transporter]);
    const supplierId = objectIdOrNull(body.supplierId) || await findIdByName('contact', [supplier, body.supplierName]);
    const transactionNo = String(body.transactionNo || '').trim() || await nextTransactionNo(businessId, locationId, finYear);
    const freightAmount = numberOrZero(body.freightAmount);
    const gstApplicable = body.gstApplicable === true || body.gstApplicable === 'Yes' ? 'Yes' : 'No';
    const saved = await Delivery.create({
      businessId,
      locationId,
      finYear,
      transactionNo,
      document: String(body.document || '').trim(),
      openedAt: dateOrNull(body.openedAt) || new Date(),
      transactionDate: dateOrNull(transactionDate),
      transporterId,
      lrNumber,
      bookingDate: dateOrNull(body.bookingDate),
      supplierId,
      invPmNumber: String(body.invPmNumber || body.invoiceNumber || '').trim(),
      parcelQty: numberOrZero(body.parcelQty ?? body.parcelQuantity),
      value: numberOrZero(body.value),
      freightAmount,
      gstApplicable,
      gstRate: numberOrZero(body.gstRate),
      inputCgst: numberOrZero(body.inputCgst),
      inputSgst: numberOrZero(body.inputSgst),
      totalFreight: numberOrZero(body.totalFreight) || freightAmount,
      autoCharges: numberOrZero(body.autoCharges),
      tips: body.tips === '' || body.tips === null || body.tips === undefined ? null : numberOrZero(body.tips),
    });

    return res.status(201).json({
      message: 'Goods received transaction saved successfully.',
      transactionId: saved._id,
      transactionNo: saved.transactionNo,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { createGoodsReceived };
