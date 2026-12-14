const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const express = require('express');
const { initDB } = require('./db');
const { corsMiddleware, helmetMiddleware, apiLimiter } = require('./middleware/security');
const { UPLOAD_ROOT } = require('./services/media');
console.log('A: media yuklandi');

const { startTelegramBot } = require('./services/telegram');
console.log('B: telegram yuklandi');

const authRoutes = require('./routes/auth');
console.log('C: auth yuklandi');

const listingsRoutes = require('./routes/listings');
console.log('D: listings yuklandi');

const adminRoutes = require('./routes/admin');
console.log('E: admin yuklandi');

const tours3dRoutes = require('./routes/tours3d');
console.log('F: tours3d yuklandi');

const app = express();
const PORT = process.env.PORT || 5001;

console.log('G: app yaratildi');
app.set('trust proxy', 1);

if (typeof helmetMiddleware === 'function') {
  app.use((req, res, next) => {
    helmetMiddleware(req, res, (err) => {
      if (err) {
        console.error('[HELMET SKIPPED ERR]:', err.message);
        return next();
      }
      next();
    });
  });
}

app.use((req, res, next) => {
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  next();
});

if (typeof corsMiddleware === 'function') {
  app.use((req, res, next) => {
    corsMiddleware(req, res, (err) => {
      if (err) {
        console.error('[CORS SKIPPED ERR]:', err.message);
        return next();
      }
      next();
    });
  });
}

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use('/api', apiLimiter);

// Lokal yuklangan rasm va videolarni berish
app.use('/uploads', express.static(UPLOAD_ROOT, { maxAge: '7d' }));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/listings', listingsRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/tours3d', tours3dRoutes);
console.log('H: routelar ulandi');

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'UyGo Real Estate API', timestamp: new Date().toISOString() });
});

// Production da React build fayllarini uzatish
const clientDist = path.resolve(__dirname, '..', 'client', 'dist');
console.log('clientDist path:', clientDist, 'exists:', fs.existsSync(clientDist));

if (fs.existsSync(clientDist)) {
  app.use(
    express.static(clientDist, {
      maxAge: '1d',
      index: false,
      fallthrough: true,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        }
      },
    })
  );

  app.get('*', (req, res) => {
    if (
      req.path.startsWith('/api/') ||
      req.path.startsWith('/uploads/') ||
      req.path.startsWith('/assets/')
    ) {
      return res.status(404).type('text/plain').send('Not found');
    }

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.sendFile(path.join(clientDist, 'index.html'), (err) => {
      if (err && !res.headersSent) {
        console.error('[SENDFILE ERR]:', err);
        res.status(500).type('text/plain').send('Frontend yuklanmadi');
      }
    });
  });
}

// Express xatolarini tutuvchi middleware
app.use((err, req, res, next) => {
  console.error('[EXPRESS ERROR]:', req.method, req.url, err);
  if (res.headersSent) {
    return next(err);
  }
  res.status(err.status || 500).json({ error: err.message || 'Server xatosi' });
});

async function bootstrap() {
  try {
    console.log('1. initDB boshlandi...');
    await initDB();
    console.log('2. initDB tugadi, telegram bot boshlanyapti...');
    startTelegramBot();
    console.log('3. Bot chaqirildi, server listen qilyapti...');
    app.listen(PORT, () => {
      console.log(`🚀 UyGo server ishga tushdi: http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('❌ Serverni ishga tushirishda xatolik:', err);
    process.exit(1);
  }
}

console.log('I: bootstrap chaqirilyapti');
bootstrap();
