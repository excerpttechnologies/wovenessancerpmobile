// const express = require('express');
// const fs = require('fs');
// const multer = require('multer');
// const path = require('path');
// const apiKeyAuth = require('../middleware/apiKeyAuth');
// const {
// 	getAllData,
// 	getByBarcode,
// 	saveProductImage,
// 	addProductImage,
// 	setPrimaryProductImage,
// 	deleteProductImage,
// 	addEcomProductImage,
// } = require('../controllers/barcodeController');
// const { createGoodsReceived } = require('../controllers/goodsReceivedController');
// const { createTransporter } = require('../controllers/transporterController');

// const router = express.Router();
// const uploadDirectory = path.join(__dirname, '..', 'uploads', 'itemsbarcodeimage');
// fs.mkdirSync(uploadDirectory, { recursive: true });

// const upload = multer({
// 	storage: multer.diskStorage({
// 		destination: uploadDirectory,
// 		filename: (req, file, callback) => {
// 			const extension = path.extname(file.originalname).toLowerCase() || '.jpg';
// 			callback(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${extension}`);
// 		},
// 	}),
// 	fileFilter: (req, file, callback) => {
// 		callback(null, file.mimetype.startsWith('image/'));
// 	},
// 	limits: { fileSize: 8 * 1024 * 1024 },
// });

// const deliveryDocumentDirectory = path.join(__dirname, '..', 'uploads', 'deliverydocuments');
// fs.mkdirSync(deliveryDocumentDirectory, { recursive: true });
// const deliveryUpload = multer({
// 	storage: multer.diskStorage({
// 		destination: deliveryDocumentDirectory,
// 		filename: (req, file, callback) => {
// 			const extension = path.extname(file.originalname).toLowerCase() || '.bin';
// 			callback(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${extension}`);
// 		},
// 	}),
// 	fileFilter: (req, file, callback) => callback(null, file.mimetype.startsWith('image/') || file.mimetype === 'application/pdf'),
// 	limits: { fileSize: 10 * 1024 * 1024 },
// });

// router.get('/data', apiKeyAuth, getAllData);
// router.post('/image', apiKeyAuth, upload.single('image'), saveProductImage);
// // multiple product images, one primary (15-12-2026)
// router.post('/images', apiKeyAuth, upload.single('image'), addProductImage);
// router.post('/images/primary', apiKeyAuth, setPrimaryProductImage);
// router.post('/images/delete', apiKeyAuth, deleteProductImage);
// // e-com photos, up to 6, never replaced (19-12-2026)
// router.post('/ecom-images', apiKeyAuth, upload.single('image'), addEcomProductImage);
// router.post('/goods-received/document', apiKeyAuth, deliveryUpload.single('document'), (req, res) => {
// 	if (!req.file) return res.status(400).json({ error: 'A PDF or image document is required.' });
// 	return res.status(201).json({ document: `/uploads/deliverydocuments/${req.file.filename}` });
// });
// router.post('/goods-received', apiKeyAuth, createGoodsReceived);
// router.post('/transporter', apiKeyAuth, createTransporter);
// router.post('/transporters', apiKeyAuth, createTransporter);

// // GET /api/barcode/:barcode
// router.get('/:barcode', apiKeyAuth, getByBarcode);

// module.exports = router;




const express = require('express');
const fs = require('fs');
const multer = require('multer');
const path = require('path');
const apiKeyAuth = require('../middleware/apiKeyAuth');
const {
	getAllData,
	getByBarcode,
	saveProductImage,
	addProductImage,
	setPrimaryProductImage,
	deleteProductImage,
	addEcomProductImage,
} = require('../controllers/barcodeController');
const { createGoodsReceived } = require('../controllers/goodsReceivedController');
const { createTransporter } = require('../controllers/transporterController');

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
	limits: { fileSize: 20 * 1024 * 1024 }, // 26-12-2026: was 8 MB; full-quality photos are bigger
});

const deliveryDocumentDirectory = path.join(__dirname, '..', 'uploads', 'deliverydocuments');
fs.mkdirSync(deliveryDocumentDirectory, { recursive: true });
const deliveryUpload = multer({
	storage: multer.diskStorage({
		destination: deliveryDocumentDirectory,
		filename: (req, file, callback) => {
			const extension = path.extname(file.originalname).toLowerCase() || '.bin';
			callback(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${extension}`);
		},
	}),
	fileFilter: (req, file, callback) => callback(null, file.mimetype.startsWith('image/') || file.mimetype === 'application/pdf'),
	limits: { fileSize: 10 * 1024 * 1024 },
});

router.get('/data', apiKeyAuth, getAllData);
router.post('/image', apiKeyAuth, upload.single('image'), saveProductImage);
// multiple product images, one primary (15-12-2026)
router.post('/images', apiKeyAuth, upload.single('image'), addProductImage);
router.post('/images/primary', apiKeyAuth, setPrimaryProductImage);
router.post('/images/delete', apiKeyAuth, deleteProductImage);
// e-com photos, up to 6, never replaced (19-12-2026)
router.post('/ecom-images', apiKeyAuth, upload.single('image'), addEcomProductImage);
router.post('/goods-received/document', apiKeyAuth, deliveryUpload.single('document'), (req, res) => {
	if (!req.file) return res.status(400).json({ error: 'A PDF or image document is required.' });
	return res.status(201).json({ document: `/uploads/deliverydocuments/${req.file.filename}` });
});
router.post('/goods-received', apiKeyAuth, createGoodsReceived);
router.post('/transporter', apiKeyAuth, createTransporter);
router.post('/transporters', apiKeyAuth, createTransporter);

// GET /api/barcode/:barcode
router.get('/:barcode', apiKeyAuth, getByBarcode);

module.exports = router;

