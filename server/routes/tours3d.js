const express = require('express');
const path = require('path');
const { get, run, query } = require('../db');
const { authenticateToken } = require('../middleware/auth');
const { sanitizeText } = require('../middleware/security');
const { enqueueTour3DJob } = require('../services/tour3dWorker');

const router = express.Router();

function parseRooms(raw) {
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// 1. E'lon uchun 4K 3D Virtual Tur ma'lumotlarini olish
router.get('/:listingId', async (req, res) => {
  try {
    const listingId = Number(req.params.listingId);
    if (!listingId) return res.status(400).json({ error: 'Noto‘g‘ri ID' });

    const tour = await get('SELECT * FROM virtual_tours_3d WHERE listing_id = ?', [listingId]);
    const owner = await get(
      `SELECT l.title, l.region, l.district, u.full_name AS owner_name, u.phone AS owner_phone, u.telegram_username AS owner_telegram
       FROM listings l JOIN users u ON u.id = l.owner_id WHERE l.id = ?`,
      [listingId]
    );

    if (!tour) {
      return res.status(404).json({ error: 'Bu e’lon uchun 3D maket hali yaratilmagan' });
    }

    res.json({
      id: tour.id,
      listing_id: tour.listing_id,
      status: tour.status,
      progress: tour.progress,
      quality_profile: tour.quality_profile,
      source_video_url: tour.source_video_url,
      rooms: parseRooms(tour.rooms_json),
      error_message: tour.error_message || '',
      listing: owner || null,
      updated_at: tour.updated_at,
    });
  } catch (err) {
    console.error('[GET 3D TOUR ERROR]', err);
    res.status(500).json({ error: '3D turni yuklashda xatolik' });
  }
});

// 2. 3D Virtual Turni qayta yaratish (E'lon egasi yoki Admin)
router.post('/:listingId/rebuild', authenticateToken, async (req, res) => {
  try {
    const listingId = Number(req.params.listingId);
    const listing = await get('SELECT owner_id FROM listings WHERE id = ?', [listingId]);
    if (!listing) return res.status(404).json({ error: 'E’lon topilmadi' });
    if (listing.owner_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Ruxsat yo‘q' });
    }

    const mediaRows = await query(
      `SELECT media_type, url, public_id, storage_provider, duration_seconds
       FROM listing_media WHERE listing_id = ? ORDER BY sort_order ASC`,
      [listingId]
    );
    const video = mediaRows.find((m) => m.media_type === 'video');
    const images = mediaRows.filter((m) => m.media_type === 'image').map((m) => m.url);

    let videoLocalPath = '';
    if (video && video.storage_provider === 'local' && video.public_id) {
      videoLocalPath = path.join(__dirname, '..', 'uploads', video.public_id);
    }

    await enqueueTour3DJob({
      listingId,
      sourceVideoUrl: video?.url || '',
      videoLocalPath,
      durationSeconds: video?.duration_seconds || 0,
      fallbackImages: images,
    });

    res.status(202).json({
      ok: true,
      status: 'processing',
      message: '3D Maket tayyorlash navbatga qo‘yildi...',
    });
  } catch (err) {
    console.error('[REBUILD 3D TOUR ERROR]', err);
    res.status(500).json({ error: '3D turni yaratishda xatolik' });
  }
});

// 3. Xona nomlari va Waypoint burchaklarini tahrirlash (E'lon egasi yoki Admin)
router.patch('/:listingId/rooms', authenticateToken, async (req, res) => {
  try {
    const listingId = Number(req.params.listingId);
    const listing = await get('SELECT owner_id FROM listings WHERE id = ?', [listingId]);
    if (!listing) return res.status(404).json({ error: 'E’lon topilmadi' });
    if (listing.owner_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Ruxsat yo‘q' });
    }

    const rawRooms = Array.isArray(req.body.rooms) ? req.body.rooms : null;
    if (!rawRooms || !rawRooms.length) {
      return res.status(400).json({ error: 'Xonalar ro‘yxati noto‘g‘ri' });
    }

    const cleaned = rawRooms.map((r, i) => ({
      ...r,
      id: r.id || `room_${i + 1}`,
      name: sanitizeText(String(r.name || `Xona ${i + 1}`), 60),
    }));

    await run(
      `UPDATE virtual_tours_3d SET rooms_json = ?, updated_at = CURRENT_TIMESTAMP WHERE listing_id = ?`,
      [JSON.stringify(cleaned), listingId]
    );
    res.json({ ok: true, rooms: cleaned });
  } catch (err) {
    res.status(500).json({ error: 'Xonalarni saqlashda xatolik' });
  }
});

module.exports = router;
