const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { get, run } = require('../db');
const {
  otpLimiter,
  authVerifyLimiter,
  sanitizeText,
  normalizePhone,
} = require('../middleware/security');
const {
  JWT_REFRESH_SECRET,
  generateTokens,
  hashToken,
  authenticateToken,
} = require('../middleware/auth');
const {
  isTelegramConfigured,
  BOT_USERNAME,
  sendTelegramMessage,
  rememberPlainOtp,
} = require('../services/telegram');

const router = express.Router();

// Helper: Normalize login identifier (accepts either username or phone number)
function normalizeLoginId(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  const digits = s.replace(/\D/g, '');
  // If it looks like a phone number (only phone chars and >= 9 digits)
  if (/^[+\d\s\-()]+$/.test(s) && digits.length >= 9) {
    return normalizePhone(s) || s.toLowerCase();
  }
  const clean = s.toLowerCase().replace(/\s+/g, '');
  if (clean.length < 3 || clean.length > 50) return null;
  return clean;
}

// 0. Oddiy Ro'yxatdan o'tish (Login/Telefon + Parol)
router.post('/register', authVerifyLimiter, async (req, res) => {
  try {
    const fullName = sanitizeText(req.body.full_name || '', 120);
    const rawLogin = req.body.login || req.body.phone || '';
    const loginId = normalizeLoginId(rawLogin);
    const password = String(req.body.password || '');
    const role = req.body.role === 'owner' ? 'owner' : 'seeker';

    if (!fullName || fullName.length < 2) {
      return res.status(400).json({ error: 'Ism-familiyangizni kiriting (kamida 2 belgi)' });
    }
    if (!loginId) {
      return res.status(400).json({ error: 'Login (kamida 3 belgi) yoki telefon raqamni to‘g‘ri kiriting' });
    }
    if (password.length < 4) {
      return res.status(400).json({ error: 'Parol kamida 4 ta belgidan iborat bo‘lsin' });
    }

    const existing = await get('SELECT id FROM users WHERE LOWER(phone) = LOWER(?)', [loginId]);
    if (existing) {
      return res.status(409).json({ error: 'Bu login yoki telefon raqam allaqachon ro‘yxatdan o‘tgan!' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const insertRes = await run(
      `INSERT INTO users (full_name, phone, password_hash, role, active_mode, is_verified)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [fullName, loginId, passwordHash, role, role, true]
    ).catch(() =>
      run(
        `INSERT INTO users (full_name, phone, password_hash, role, active_mode, is_verified)
         VALUES (?, ?, ?, ?, ?, 1)`,
        [fullName, loginId, passwordHash, role, role]
      )
    );

    const user = await get('SELECT * FROM users WHERE id = ?', [insertRes.id]);
    const { accessToken, refreshToken } = generateTokens(user);
    await run('UPDATE users SET refresh_token_hash = ? WHERE id = ?', [
      hashToken(refreshToken),
      user.id,
    ]);

    res.status(201).json({
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        full_name: user.full_name,
        phone: user.phone,
        role: user.role,
        active_mode: user.active_mode,
        is_verified: Boolean(user.is_verified),
        telegram_connected: Boolean(user.telegram_chat_id),
      },
    });
  } catch (err) {
    console.error('[REGISTER ERROR]', err);
    res.status(500).json({ error: 'Ro‘yxatdan o‘tishda server xatoligi' });
  }
});

// 0b. Oddiy Kirish (Login/Telefon + Parol)
router.post('/login', authVerifyLimiter, async (req, res) => {
  try {
    const rawLogin = req.body.login || req.body.phone || '';
    const loginId = normalizeLoginId(rawLogin);
    const password = String(req.body.password || '');

    if (!loginId || !password) {
      return res.status(400).json({ error: 'Login/telefon va parolni kiriting' });
    }

    const user = await get('SELECT * FROM users WHERE LOWER(phone) = LOWER(?)', [loginId]);
    if (!user) {
      return res.status(401).json({ error: 'Login yoki parol noto‘g‘ri' });
    }
    if (user.is_blocked) {
      return res.status(403).json({ error: 'Akkauntingiz administrator tomonidan bloklangan.' });
    }
    if (!user.password_hash) {
      return res.status(400).json({
        error: 'Bu akkaunt parolsiz (Telegram OTP orqali) ochilgan. Telegram OTP tabidan kiring yoki yangi login yarating.',
      });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Login yoki parol noto‘g‘ri' });
    }

    const { accessToken, refreshToken } = generateTokens(user);
    await run('UPDATE users SET refresh_token_hash = ? WHERE id = ?', [
      hashToken(refreshToken),
      user.id,
    ]);

    res.json({
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        full_name: user.full_name,
        phone: user.phone,
        role: user.role,
        active_mode: user.active_mode,
        is_verified: Boolean(user.is_verified),
        telegram_connected: Boolean(user.telegram_chat_id),
      },
    });
  } catch (err) {
    console.error('[LOGIN ERROR]', err);
    res.status(500).json({ error: 'Kirishda server xatoligi' });
  }
});

// 1. OTP yuborish (1 daqiqada 1 marta, 3 daqiqa amal qiladi)
router.post('/send-otp', otpLimiter, async (req, res) => {
  try {
    const phone = normalizePhone(req.body.phone);
    const role = req.body.role === 'owner' ? 'owner' : 'seeker';
    const fullName = sanitizeText(req.body.full_name || 'Foydalanuvchi', 120);

    if (!phone) {
      return res.status(400).json({ error: 'Telefon raqamini to‘g‘ri kiriting (masalan: +998901234567)' });
    }

    const existingUser = await get('SELECT id, is_blocked, telegram_chat_id FROM users WHERE phone = ?', [phone]);
    if (existingUser?.is_blocked) {
      return res.status(403).json({ error: 'Bu raqam administrator tomonidan bloklangan.' });
    }

    // 6 xonali tasodifiy OTP
    const code = String(crypto.randomInt(100000, 999999));
    const codeHash = hashToken(`${phone}:${code}`);
    const expiresAt = Date.now() + 3 * 60 * 1000; // 3 daqiqa

    await run(
      `INSERT INTO otp_codes (phone, code_hash, role, full_name, expires_at) VALUES (?, ?, ?, ?, ?)`,
      [phone, codeHash, role, fullName, expiresAt]
    );

    rememberPlainOtp(phone, code, expiresAt);

    let sentViaTelegram = false;
    if (existingUser?.telegram_chat_id && isTelegramConfigured()) {
      sentViaTelegram = await sendTelegramMessage(
        existingUser.telegram_chat_id,
        `🏠 <b>UyGo</b> tasdiqlash kodingiz:\n\n🔐 <code>${code}</code>\n\n⏳ Kod <b>3 daqiqa</b> amal qiladi. Hech kimga bermang!`
      );
    }

    if (!sentViaTelegram) {
      console.log(`🔐 [DEV / OTP] Telefon: ${phone} | Kod: ${code} (3 daqiqa)`);
    }

    const cleanDigits = phone.replace('+', '');
    const telegramDeepLink = isTelegramConfigured()
      ? `https://t.me/${BOT_USERNAME}?start=otp_${cleanDigits}`
      : null;

    res.json({
      ok: true,
      sent_via_telegram: sentViaTelegram,
      telegram_configured: isTelegramConfigured(),
      telegram_deep_link: telegramDeepLink,
      expires_in_seconds: 180,
      dev_hint: !isTelegramConfigured() && process.env.NODE_ENV !== 'production' ? code : undefined,
      message: sentViaTelegram
        ? 'Tasdiqlash kodi Telegram botingizga yuborildi!'
        : telegramDeepLink
          ? 'Telegram botni ochib Start bosing — kod darhol keladi!'
          : 'Dev rejim: kod server konsoliga chiqarildi.',
    });
  } catch (err) {
    console.error('[SEND OTP ERROR]', err);
    res.status(500).json({ error: 'OTP yuborishda server xatoligi' });
  }
});

// 2. OTP tasdiqlash (Brute-force himoyasi bilan: max 5 urinish)
router.post('/verify-otp', authVerifyLimiter, async (req, res) => {
  try {
    const phone = normalizePhone(req.body.phone);
    const code = String(req.body.code || '').trim();
    const role = req.body.role === 'owner' ? 'owner' : 'seeker';
    const fullName = sanitizeText(req.body.full_name || '', 120);

    if (!phone || !/^\d{5,6}$/.test(code)) {
      return res.status(400).json({ error: 'Telefon raqami va 6 xonali kodni kiriting' });
    }

    const otp = await get(
      `SELECT * FROM otp_codes WHERE phone = ? AND is_used = ? ORDER BY id DESC LIMIT 1`,
      [phone, false]
    ).catch(() =>
      get(`SELECT * FROM otp_codes WHERE phone = ? AND is_used = 0 ORDER BY id DESC LIMIT 1`, [phone])
    );

    if (!otp) {
      return res.status(400).json({ error: 'Faol tasdiqlash kodi topilmadi. Qayta kod so‘rang.' });
    }

    if (otp.expires_at < Date.now()) {
      return res.status(400).json({ error: 'Tasdiqlash kodi muddati (3 daqiqa) tugagan. Qayta so‘rang.' });
    }

    if (otp.attempts >= 5) {
      return res.status(429).json({ error: 'Juda ko‘p xato urinish! Yangi kod so‘rang.' });
    }

    const expectedHash = hashToken(`${phone}:${code}`);
    if (otp.code_hash !== expectedHash) {
      await run('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?', [otp.id]);
      return res.status(400).json({
        error: `Tasdiqlash kodi noto‘g‘ri (${4 - otp.attempts} ta urinish qoldi)`,
      });
    }

    await run('UPDATE otp_codes SET is_used = ? WHERE id = ?', [true, otp.id]).catch(() =>
      run('UPDATE otp_codes SET is_used = 1 WHERE id = ?', [otp.id])
    );

    let user = await get('SELECT * FROM users WHERE phone = ?', [phone]);
    if (!user) {
      const displayName = fullName || otp.full_name || `Mijoz ${phone.slice(-4)}`;
      const insertRes = await run(
        `INSERT INTO users (full_name, phone, role, active_mode) VALUES (?, ?, ?, ?)`,
        [displayName, phone, role, role]
      );
      user = await get('SELECT * FROM users WHERE id = ?', [insertRes.id]);
    } else if (user.is_blocked) {
      return res.status(403).json({ error: 'Akkauntingiz bloklangan.' });
    }

    const { accessToken, refreshToken } = generateTokens(user);
    await run('UPDATE users SET refresh_token_hash = ? WHERE id = ?', [
      hashToken(refreshToken),
      user.id,
    ]);

    res.json({
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        full_name: user.full_name,
        phone: user.phone,
        role: user.role,
        active_mode: user.active_mode,
        is_verified: Boolean(user.is_verified),
        telegram_connected: Boolean(user.telegram_chat_id),
      },
    });
  } catch (err) {
    console.error('[VERIFY OTP ERROR]', err);
    res.status(500).json({ error: 'Tasdiqlashda server xatoligi' });
  }
});

// 3. Admin kirish (IsuzuGo uslubida: timingSafeEqual bilan .env ADMIN_SECRET tekshiruvi)
router.post('/admin-login', authVerifyLimiter, async (req, res) => {
  try {
    const secret = String(req.body.secret || '');
    const expected = process.env.ADMIN_SECRET || '';
    if (!expected || secret.length !== expected.length) {
      return res.status(401).json({ error: 'Admin maxfiy kaliti noto‘g‘ri' });
    }
    const isMatch = crypto.timingSafeEqual(Buffer.from(secret), Buffer.from(expected));
    if (!isMatch) {
      return res.status(401).json({ error: 'Admin maxfiy kaliti noto‘g‘ri' });
    }

    const adminPhone = process.env.ADMIN_PHONE || '+998900000000';
    const admin = await get('SELECT * FROM users WHERE phone = ?', [adminPhone]);
    if (!admin) {
      return res.status(404).json({ error: 'Admin foydalanuvchisi topilmadi' });
    }

    const { accessToken, refreshToken } = generateTokens(admin);
    await run('UPDATE users SET refresh_token_hash = ? WHERE id = ?', [
      hashToken(refreshToken),
      admin.id,
    ]);

    res.json({
      accessToken,
      refreshToken,
      user: {
        id: admin.id,
        full_name: admin.full_name,
        phone: admin.phone,
        role: admin.role,
        active_mode: admin.active_mode,
        is_verified: true,
      },
    });
  } catch (err) {
    console.error('[ADMIN LOGIN ERROR]', err);
    res.status(500).json({ error: 'Admin kirishda xatolik' });
  }
});

// 4. Refresh Token orqali yangi Access Token olish
router.post('/refresh', async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) return res.status(401).json({ error: 'Refresh token yo‘q' });

    const decoded = jwt.verify(refreshToken, JWT_REFRESH_SECRET);
    const user = await get('SELECT * FROM users WHERE id = ?', [decoded.id]);
    if (!user || user.is_blocked || user.refresh_token_hash !== hashToken(refreshToken)) {
      return res.status(401).json({ error: 'Refresh token yaroqsiz' });
    }

    const tokens = generateTokens(user);
    await run('UPDATE users SET refresh_token_hash = ? WHERE id = ?', [
      hashToken(tokens.refreshToken),
      user.id,
    ]);

    res.json(tokens);
  } catch {
    res.status(401).json({ error: 'Refresh token muddati tugagan' });
  }
});

// 5. Joriy foydalanuvchi ma'lumotlari
router.get('/me', authenticateToken, (req, res) => {
  res.json({
    user: {
      id: req.user.id,
      full_name: req.user.full_name,
      phone: req.user.phone,
      role: req.user.role,
      active_mode: req.user.active_mode,
      is_verified: Boolean(req.user.is_verified),
      telegram_connected: Boolean(req.user.telegram_chat_id),
    },
  });
});

// 6. Bir tugma bilan rejimni almashtirish: Uy qidiruvchi <-> Uy beruvchi
router.patch('/switch-mode', authenticateToken, async (req, res) => {
  try {
    const nextMode = req.body.mode === 'owner' ? 'owner' : 'seeker';
    await run('UPDATE users SET active_mode = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [
      nextMode,
      req.user.id,
    ]);
    res.json({ ok: true, active_mode: nextMode });
  } catch (err) {
    console.error('[SWITCH MODE ERROR]', err);
    res.status(500).json({ error: 'Rejimni almashtirishda xatolik' });
  }
});

// 7. Chiqish
router.post('/logout', authenticateToken, async (req, res) => {
  await run('UPDATE users SET refresh_token_hash = ? WHERE id = ?', ['', req.user.id]).catch(() => {});
  res.json({ ok: true });
});

module.exports = router;
