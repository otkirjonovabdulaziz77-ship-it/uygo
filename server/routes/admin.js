const express = require('express');
const { query, get, run, isPostgres } = require('../db');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { sanitizeText } = require('../middleware/security');
const { notifyListingModeration, broadcastToUsers } = require('../services/telegram');

const router = express.Router();

// Ochiq sozlamalar (support_phone)
router.get('/public-settings', async (req, res) => {
  try {
    const rows = await query('SELECT key, value FROM app_settings');
    const result = {};
    for (const r of rows) result[r.key] = r.value;
    res.json(result);
  } catch {
    res.json({ support_phone: '+998 71 200 00 00' });
  }
});

// Quyidagi barcha endpointlar faqat admin uchun
router.use(authenticateToken, requireRole('admin'));

// 1. Dashboard Statistikasi (IsuzuGo uslubida + grafik ma'lumotlar)
router.get('/stats', async (req, res) => {
  try {
    const usersTotal = await get('SELECT COUNT(*) AS cnt FROM users');
    const seekersTotal = await get(`SELECT COUNT(*) AS cnt FROM users WHERE role = 'seeker'`);
    const ownersTotal = await get(`SELECT COUNT(*) AS cnt FROM users WHERE role = 'owner'`);
    const listingsActive = await get(`SELECT COUNT(*) AS cnt FROM listings WHERE moderation_status = 'approved'`);
    const listingsPending = await get(`SELECT COUNT(*) AS cnt FROM listings WHERE moderation_status = 'pending'`);
    const listingsBooked = await get(`SELECT COUNT(*) AS cnt FROM listings WHERE availability_status = 'booked'`);
    const openReports = await get(`SELECT COUNT(*) AS cnt FROM reports WHERE status = 'open'`);

    const todaySql = isPostgres
      ? `SELECT COUNT(*) AS cnt FROM listings WHERE created_at >= CURRENT_DATE`
      : `SELECT COUNT(*) AS cnt FROM listings WHERE DATE(created_at) = DATE('now')`;
    const listingsToday = await get(todaySql);

    const chartSql = isPostgres
      ? `SELECT TO_CHAR(created_at, 'YYYY-MM-DD') AS day, COUNT(*) AS total,
         SUM(CASE WHEN availability_status = 'booked' THEN 1 ELSE 0 END) AS booked
         FROM listings WHERE created_at >= NOW() - INTERVAL '7 days'
         GROUP BY day ORDER BY day ASC`
      : `SELECT DATE(created_at) AS day, COUNT(*) AS total,
         SUM(CASE WHEN availability_status = 'booked' THEN 1 ELSE 0 END) AS booked
         FROM listings WHERE created_at >= DATE('now', '-7 days')
         GROUP BY day ORDER BY day ASC`;
    const chart = await query(chartSql);

    res.json({
      users_total: Number(usersTotal?.cnt || 0),
      seekers_total: Number(seekersTotal?.cnt || 0),
      owners_total: Number(ownersTotal?.cnt || 0),
      listings_active: Number(listingsActive?.cnt || 0),
      listings_pending: Number(listingsPending?.cnt || 0),
      listings_booked: Number(listingsBooked?.cnt || 0),
      listings_today: Number(listingsToday?.cnt || 0),
      open_reports: Number(openReports?.cnt || 0),
      chart,
    });
  } catch (err) {
    console.error('[ADMIN STATS ERROR]', err);
    res.status(500).json({ error: 'Statistikani yuklashda xatolik' });
  }
});

// 2. Moderatsiya navbati va barcha e'lonlar
router.get('/listings', async (req, res) => {
  try {
    const status = req.query.status || 'pending';
    let where = '';
    const params = [];
    if (status !== 'all') {
      where = 'WHERE l.moderation_status = ?';
      params.push(status);
    }

    const rows = await query(
      `SELECT l.*, u.full_name AS owner_name, u.phone AS owner_phone, u.is_verified AS owner_verified
       FROM listings l
       JOIN users u ON u.id = l.owner_id
       ${where}
       ORDER BY l.created_at DESC
       LIMIT 150`,
      params
    );

    if (!rows.length) return res.json([]);
    const ids = rows.map((r) => r.id);
    const placeholders = ids.map(() => '?').join(',');
    const mediaRows = await query(
      `SELECT id, listing_id, media_type, url, duration_seconds, sort_order
       FROM listing_media WHERE listing_id IN (${placeholders}) ORDER BY sort_order ASC`,
      ids
    );
    const byListing = new Map();
    for (const m of mediaRows) {
      if (!byListing.has(m.listing_id)) byListing.set(m.listing_id, []);
      byListing.get(m.listing_id).push(m);
    }

    const enriched = rows.map((l) => {
      const media = byListing.get(l.id) || [];
      return {
        ...l,
        is_vip: Boolean(l.is_vip),
        owner_verified: Boolean(l.owner_verified),
        images: media.filter((m) => m.media_type === 'image'),
        video: media.find((m) => m.media_type === 'video') || null,
      };
    });
    res.json(enriched);
  } catch (err) {
    console.error('[ADMIN LISTINGS ERROR]', err);
    res.status(500).json({ error: 'E’lonlarni yuklashda xatolik' });
  }
});

// 3. E'lonni tasdiqlash yoki rad etish (+ Telegram bot xabarnomasi)
router.patch('/listings/:id/moderate', async (req, res) => {
  try {
    const listingId = Number(req.params.id);
    const status = req.body.status === 'approved' ? 'approved' : 'rejected';
    const reason = sanitizeText(req.body.reason || '', 300);

    const listing = await get(
      `SELECT l.*, u.telegram_chat_id FROM listings l JOIN users u ON u.id = l.owner_id WHERE l.id = ?`,
      [listingId]
    );
    if (!listing) return res.status(404).json({ error: 'E’lon topilmadi' });

    await run(
      `UPDATE listings SET moderation_status = ?, rejection_reason = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [status, status === 'rejected' ? reason : '', listingId]
    );

    await notifyListingModeration({ telegram_chat_id: listing.telegram_chat_id }, listing, status, reason);
    res.json({ ok: true, status });
  } catch (err) {
    console.error('[MODERATE ERROR]', err);
    res.status(500).json({ error: 'Moderatsiyada xatolik' });
  }
});

// 4. VIP / Top status berish va muddatini belgilash
router.patch('/listings/:id/vip', async (req, res) => {
  try {
    const listingId = Number(req.params.id);
    const isVip = Boolean(req.body.is_vip);
    const days = Math.max(1, Math.min(365, Number(req.body.days || 7)));

    const vipUntil = isVip ? new Date(Date.now() + days * 86400000).toISOString() : null;
    await run(
      `UPDATE listings SET is_vip = ?, vip_until = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [isPostgres ? isVip : isVip ? 1 : 0, vipUntil, listingId]
    );
    res.json({ ok: true, is_vip: isVip, vip_until: vipUntil });
  } catch (err) {
    res.status(500).json({ error: 'VIP holatini o‘zgartirishda xatolik' });
  }
});

// 5. Foydalanuvchilar nazorati
router.get('/users', async (req, res) => {
  try {
    const rows = await query(
      `SELECT u.id, u.full_name, u.phone, u.role, u.active_mode, u.telegram_chat_id, u.telegram_username,
              u.is_verified, u.is_blocked, u.blacklist_reason, u.created_at,
              (SELECT COUNT(*) FROM listings WHERE owner_id = u.id) AS listings_count
       FROM users u
       ORDER BY u.created_at DESC`
    );
    res.json(
      rows.map((u) => ({
        ...u,
        is_verified: Boolean(u.is_verified),
        is_blocked: Boolean(u.is_blocked),
        telegram_connected: Boolean(u.telegram_chat_id),
      }))
    );
  } catch (err) {
    res.status(500).json({ error: 'Foydalanuvchilarni yuklashda xatolik' });
  }
});

router.patch('/users/:id/block', async (req, res) => {
  try {
    const userId = Number(req.params.id);
    const isBlocked = Boolean(req.body.is_blocked);
    const reason = sanitizeText(req.body.reason || '', 250);
    await run('UPDATE users SET is_blocked = ?, blacklist_reason = ? WHERE id = ?', [
      isPostgres ? isBlocked : isBlocked ? 1 : 0,
      isBlocked ? reason : '',
      userId,
    ]);
    res.json({ ok: true, is_blocked: isBlocked });
  } catch (err) {
    res.status(500).json({ error: 'Bloklashda xatolik' });
  }
});

router.patch('/users/:id/verify', async (req, res) => {
  try {
    const userId = Number(req.params.id);
    const isVerified = Boolean(req.body.is_verified);
    await run('UPDATE users SET is_verified = ? WHERE id = ?', [
      isPostgres ? isVerified : isVerified ? 1 : 0,
      userId,
    ]);
    res.json({ ok: true, is_verified: isVerified });
  } catch (err) {
    res.status(500).json({ error: 'Tasdiqlashda xatolik' });
  }
});

// 6. Shikoyatlar
router.get('/reports', async (req, res) => {
  try {
    const rows = await query(
      `SELECT r.*, l.title AS listing_title, u.full_name AS reporter_name, u.phone AS reporter_phone
       FROM reports r
       JOIN listings l ON l.id = r.listing_id
       JOIN users u ON u.id = r.reporter_id
       ORDER BY r.created_at DESC`
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Shikoyatlarni yuklashda xatolik' });
  }
});

router.patch('/reports/:id', async (req, res) => {
  try {
    const status = req.body.status === 'resolved' ? 'resolved' : 'dismissed';
    await run('UPDATE reports SET status = ? WHERE id = ?', [status, Number(req.params.id)]);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Shikoyatni yangilashda xatolik' });
  }
});

// 7. Telegram Bot Broadcast
router.post('/broadcast', async (req, res) => {
  try {
    const target = req.body.target || 'all'; // 'all' | 'seeker' | 'owner'
    const message = sanitizeText(req.body.message || '', 1500);
    if (!message) return res.status(400).json({ error: 'Xabar matni bo‘sh bo‘lmasin' });

    let sql = `SELECT telegram_chat_id FROM users WHERE telegram_chat_id <> '' AND is_blocked = ${isPostgres ? 'FALSE' : '0'}`;
    const params = [];
    if (target === 'seeker' || target === 'owner') {
      sql += ' AND role = ?';
      params.push(target);
    }

    const users = await query(sql, params);
    const chatIds = users.map((u) => u.telegram_chat_id);
    const result = await broadcastToUsers(chatIds, message);
    res.json({ ok: true, total_targets: chatIds.length, ...result });
  } catch (err) {
    console.error('[BROADCAST ERROR]', err);
    res.status(500).json({ error: 'Broadcast yuborishda xatolik' });
  }
});

// 8. Sozlamalarni yangilash
router.patch('/settings', async (req, res) => {
  try {
    const supportPhone = sanitizeText(req.body.support_phone || '', 40);
    if (supportPhone) {
      const exists = await get('SELECT key FROM app_settings WHERE key = ?', ['support_phone']);
      if (exists) {
        await run('UPDATE app_settings SET value = ? WHERE key = ?', [supportPhone, 'support_phone']);
      } else {
        await run('INSERT INTO app_settings (key, value) VALUES (?, ?)', ['support_phone', supportPhone]);
      }
    }
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Sozlamalarni saqlashda xatolik' });
  }
});

module.exports = router;
