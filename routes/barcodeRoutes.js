const express = require('express');
const fs = require('fs');
const multer = require('multer');
const path = require('path');
const apiKeyAuth = require('../middleware/apiKeyAuth');
const { getAllData, getByBarcode, saveProductImage } = require('../controllers/barcodeController');

const router = express.Router();
const uploadDirectory = path.join(__dirname, '..', 'uploads', 'itemsbarcodeimage');
fs.mkdirSync(uploadDirectory, { recursive: true });

const upload = multer({
	storage: multer.diskStorage({
		destination: uploadDirectory,
		filename: (req, file, callback) => {
			const extension = path.extname(file.originalname).toLowerCase() || '.jpg';
			callback(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${extension}`);
		},
	}),
	fileFilter: (req, file, callback) => {
		callback(null, file.mimetype.startsWith('image/'));
	},
	limits: { fileSize: 8 * 1024 * 1024 },
});

router.get('/data', apiKeyAuth, getAllData);
router.post('/image', apiKeyAuth, upload.single('image'), saveProductImage);

// GET /api/barcode/:barcode
router.get('/:barcode', apiKeyAuth, getByBarcode);

module.exports = router;
