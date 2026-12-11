const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const corsMiddleware = cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (
      allowedOrigins.includes(origin) ||
      /^http:\/\/localhost:\d+$/.test(origin) ||
      /^http:\/\/127\.0\.0\.1:\d+$/.test(origin)
    ) {
      return callback(null, true);
    }
    return callback(new Error('CORS siyosati bo‘yicha ruxsat berilmagan'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
});

const helmetMiddleware = helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: false,
});

// Umumiy API rate limiter
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Juda ko‘p so‘rov yuborildi. Biroz kutib qayta urinib ko‘ring.' },
});

// OTP spam himoyasi: bir raqam / IP ga 1 daqiqada 1 marta kod
const otpLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 1,
  keyGenerator: (req) => {
    const phone = normalizePhone(req.body?.phone || '');
    return phone || req.ip;
  },
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Bir raqamga 1 daqiqada faqat 1 marta kod yuboriladi. Iltimos, 60 soniya kuting.' },
});

// Brute-force himoyasi (OTP verify / Admin login)
const authVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Juda ko‘p muvaffaqiyatsiz urinish. 15 daqiqadan so‘ng qayta urinib ko‘ring.' },
});

// XSS himoyasi uchun matn sanitizatsiyasi
function sanitizeText(input, maxLen = 2000) {
  if (typeof input !== 'string') return '';
  return input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .trim()
    .slice(0, maxLen);
}

// O'zbekiston telefon raqamini normallashtirish (+998XXXXXXXXX)
function normalizePhone(raw) {
  if (!raw) return '';
  const digits = String(raw).replace(/\D/g, '');
  if (digits.length === 9) return `+998${digits}`;
  if (digits.length === 12 && digits.startsWith('998')) return `+${digits}`;
  return '';
}

module.exports = {
  corsMiddleware,
  helmetMiddleware,
  apiLimiter,
  otpLimiter,
  authVerifyLimiter,
  sanitizeText,
  normalizePhone,
};
