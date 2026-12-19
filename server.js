require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');

const connectDB = require('./config/db');
const barcodeRoutes = require('./routes/barcodeRoutes');
const apiKeyAuth = require('./middleware/apiKeyAuth');
const { createTransporter } = require('./controllers/transporterController');
const { staffLogin, ecomLogin } = require('./controllers/authController');
const errorHandler = require('./middleware/errorHandler');

const app = express();
// Behind the HTTPS reverse proxy: honour X-Forwarded-Proto so saved image
// URLs use https:// (release APKs block http:// images). 16-12-2026
app.set('trust proxy', true);

const corsOrigin = process.env.CORS_ORIGIN && process.env.CORS_ORIGIN !== '*'
  ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim())
  : true;

app.use(cors({ origin: corsOrigin }));
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.get('/health', (req, res) => {
  res.status(200).json({ ok: true, service: 'wovenessence-mobile-backend' });
});

app.use('/api/barcode', barcodeRoutes);
app.post('/api/transporter', apiKeyAuth, createTransporter);
// Staff login - users managed in ERP Staff Management -> Barcode Scan User (16-12-2026)
app.post('/api/auth/staff-login', apiKeyAuth, staffLogin);
// E-com login - users managed in ERP Staff Management -> E-com Register (19-12-2026)
app.post('/api/auth/ecom-login', apiKeyAuth, ecomLogin);

app.use((req, res) => {
  res.status(404).json({ error: 'Route not found.' });
});

app.use(errorHandler);

const PORT = process.env.PORT || 4000;

async function start() {
  try {
    await connectDB();
    app.listen(PORT, () => {
      console.log(`[server] Wovenessence mobile backend listening on port ${PORT}`);
    });
  } catch (err) {
    console.error('[server] failed to start:', err.message);
    process.exit(1);
  }
}

start();
