const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { get } = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || 'uygo_dev_access_secret_2026_x99';
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'uygo_dev_refresh_secret_2026_y88';

function generateTokens(user) {
  const payload = {
    id: user.id,
    phone: user.phone,
    role: user.role,
    active_mode: user.active_mode || (user.role === 'owner' ? 'owner' : 'seeker'),
  };
  const accessToken = jwt.sign(payload, JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '15m',
  });
  const refreshToken = jwt.sign({ id: user.id, type: 'refresh' }, JWT_REFRESH_SECRET, {
    expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
  });
  return { accessToken, refreshToken };
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Avtorizatsiya talab qilinadi' });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = await get(
      'SELECT id, full_name, phone, role, active_mode, telegram_chat_id, telegram_username, is_verified, is_blocked FROM users WHERE id = ?',
      [decoded.id]
    );
    if (!user) return res.status(401).json({ error: 'Foydalanuvchi topilmadi' });
    if (user.is_blocked) {
      return res.status(403).json({ error: 'Sizning akkauntingiz administrator tomonidan bloklangan.' });
    }
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Token muddati tugagan yoki yaroqsiz', code: 'TOKEN_EXPIRED' });
  }
}

async function optionalAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) {
    req.user = null;
    return next();
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = await get(
      'SELECT id, full_name, phone, role, active_mode, is_verified, is_blocked FROM users WHERE id = ?',
      [decoded.id]
    );
    req.user = user && !user.is_blocked ? user : null;
  } catch {
    req.user = null;
  }
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Avtorizatsiya talab qilinadi' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Bu amal uchun ruxsatingiz yo‘q' });
    }
    next();
  };
}

module.exports = {
  JWT_SECRET,
  JWT_REFRESH_SECRET,
  generateTokens,
  hashToken,
  authenticateToken,
  optionalAuth,
  requireRole,
};
