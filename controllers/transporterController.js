const mongoose = require('mongoose');
const Transporter = require('../models/Transporter');

function objectIdOrNull(value) {
  const stringValue = String(value || '').trim();
  return mongoose.isValidObjectId(stringValue) ? stringValue : null;
}

function stringArray(value) {
  return Array.isArray(value) ? value.map((item) => String(item).trim()).filter(Boolean) : [];
}

function numberOrZero(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

async function createTransporter(req, res, next) {
  try {
    const requestBody = req.body || {};
    const body = requestBody.data && typeof requestBody.data === 'object'
      ? { ...requestBody.data, ...requestBody }
      : requestBody;
    const isGoodsReceived = Boolean(body.isGoodsReceived || body.transactionDate || body.lrNumber);
    const transporterName = String(body.transporterName || body.transporter || '').trim();
    const transporterCode = String(body.transporterCode || '').trim();

    if (!transporterName || (!isGoodsReceived && !transporterCode)) {
      return res.status(400).json({ error: isGoodsReceived ? 'transporter is required.' : 'transporterName and transporterCode are required.' });
    }

    const saved = await Transporter.create({
      businessId: objectIdOrNull(body.businessId),
      locationId: objectIdOrNull(body.locationId),
      transporterName,
      transporterCode,
      freight: stringArray(body.freight),
      gstApplicable: body.gstApplicable === 'Yes' ? 'Yes' : 'No',
      autoChargesMode: stringArray(body.autoChargesMode),
      tipsMode: stringArray(body.tipsMode),
      isActive: body.isActive === 'Inactive' ? 'Inactive' : 'Active',
      transactionNo: String(body.transactionNo || '').trim(),
      transactionDate: String(body.transactionDate || '').trim(),
      transporter: String(body.transporter || '').trim(),
      lrNumber: String(body.lrNumber || '').trim(),
      bookingDate: String(body.bookingDate || '').trim(),
      supplier: String(body.supplier || '').trim(),
      supplierName: String(body.supplierName || '').trim(),
      invoiceNumber: String(body.invoiceNumber || body.invPmNumber || '').trim(),
      parcelQuantity: numberOrZero(body.parcelQuantity ?? body.parcelQty),
      value: numberOrZero(body.value),
      freightAmount: numberOrZero(body.freightAmount),
      goodsReceivedGstApplicable: body.gstApplicable === true || body.gstApplicable === 'Yes',
      autoCharges: numberOrZero(body.autoCharges),
      tips: numberOrZero(body.tips),
      isGoodsReceived,
    });

    return res.status(201).json({
      message: 'Transporter saved successfully.',
      transporterId: saved._id,
      transporter: saved,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { createTransporter };
