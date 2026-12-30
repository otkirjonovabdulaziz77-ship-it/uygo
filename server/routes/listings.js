const express = require('express');
const rateLimit = require('express-rate-limit');
const { query, get, run, isPostgres } = require('../db');
const { authenticateToken, optionalAuth } = require('../middleware/auth');
const { sanitizeText } = require('../middleware/security');
const {
  upload,
  processAndSaveImage,
  processAndSaveVideo,
  deleteMediaAssets,
  UPLOAD_ROOT,
} = require('../services/media');
const path = require('path');
const { enqueueTour3DJob } = require('../services/tour3dWorker');

const router = express.Router();

const phoneRevealLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  message: { error: 'Telefon raqamlarini ko‘rish limiti oshdi. 1 daqiqa kuting.' },
});

const DEAL_TYPES = new Set(['sale_cash', 'sale_mortgage', 'rent_monthly', 'rent_daily']);
const PROPERTY_TYPES = new Set(['apartment', 'house_cottage', 'new_building', 'commercial']);
const AVAILABILITY_STATUSES = new Set(['available', 'viewing', 'booked']);

function parseAmenities(raw) {
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function attachMediaToListings(listings) {
  if (!listings.length) return [];
  const ids = listings.map((l) => l.id);
  const placeholders = ids.map(() => '?').join(',');
  const mediaRows = await query(
    `SELECT id, listing_id, media_type, url, duration_seconds, sort_order
     FROM listing_media WHERE listing_id IN (${placeholders})
     ORDER BY sort_order ASC, id ASC`,
    ids
  );

  const tourRows = await query(
    `SELECT listing_id, status, progress FROM virtual_tours_3d WHERE listing_id IN (${placeholders})`,
    ids
  ).catch(() => []);

  const tourByListing = new Map();
  for (const t of tourRows) {
    tourByListing.set(t.listing_id, t);
  }

  const byListing = new Map();
  for (const m of mediaRows) {
    if (!byListing.has(m.listing_id)) byListing.set(m.listing_id, []);
    byListing.get(m.listing_id).push(m);
  }

  return listings.map((l) => {
    const media = byListing.get(l.id) || [];
    const tour = tourByListing.get(l.id) || null;
    return {
      ...l,
      amenities: parseAmenities(l.amenities),
      is_negotiable: Boolean(l.is_negotiable),
      utilities_included: Boolean(l.utilities_included),
      is_vip: Boolean(l.is_vip),
      has_video: Boolean(l.has_video),
      has_3d_tour: Boolean(l.has_3d_tour || tour?.status === 'ready'),
      tour_3d_status: tour?.status || null,
      tour_3d_progress: tour?.progress ?? 0,
      owner_verified: Boolean(l.owner_verified),
      images: media.filter((m) => m.media_type === 'image'),
      video: media.find((m) => m.media_type === 'video') || null,
    };
  });
}

// 1. Barcha tasdiqlangan e'lonlarni aqlli filtrlar bilan olish
router.get('/', optionalAuth, async (req, res) => {
  try {
    const {
      deal_type,
      property_type,
      region,
      district,
      rooms,
      min_price,
      max_price,
      currency,
      posted_by,
      has_video,
      amenity,
      search,
    } = req.query;

    const conditions = [`l.moderation_status = 'approved'`];
    const params = [];

    if (deal_type && deal_type !== 'all') {
      if (deal_type === 'rent') {
        conditions.push(`l.deal_type IN ('rent_monthly', 'rent_daily')`);
      } else if (deal_type === 'sale') {
        conditions.push(`l.deal_type IN ('sale_cash', 'sale_mortgage')`);
      } else if (DEAL_TYPES.has(deal_type)) {
        conditions.push(`l.deal_type = ?`);
        params.push(deal_type);
      }
    }

    if (property_type && property_type !== 'all' && PROPERTY_TYPES.has(property_type)) {
      conditions.push(`l.property_type = ?`);
      params.push(property_type);
    }

    if (region && region !== 'Barchasi') {
      conditions.push(`l.region = ?`);
      params.push(region);
    }

    if (district && district !== 'Barchasi') {
      conditions.push(`l.district = ?`);
      params.push(district);
    }

    if (rooms && rooms !== 'all') {
      const rNum = Number(rooms);
      if (rNum >= 5) {
        conditions.push(`l.rooms >= 5`);
      } else if (rNum >= 1) {
        conditions.push(`l.rooms = ?`);
        params.push(rNum);
      }
    }

    if (currency && (currency === 'USD' || currency === 'UZS')) {
      conditions.push(`l.currency = ?`);
      params.push(currency);
    }

    if (min_price !== undefined && min_price !== '') {
      conditions.push(`l.price >= ?`);
      params.push(Number(min_price));
    }

    if (max_price !== undefined && max_price !== '') {
      conditions.push(`l.price <= ?`);
      params.push(Number(max_price));
    }

    if (posted_by && (posted_by === 'owner' || posted_by === 'agent')) {
      conditions.push(`l.posted_by = ?`);
      params.push(posted_by);
    }

    if (has_video === 'true' || has_video === '1') {
      conditions.push(`l.has_video = ?`);
      params.push(isPostgres ? true : 1);
    }

    if (search) {
      const term = `%${sanitizeText(search, 80).toLowerCase()}%`;
      conditions.push(`(LOWER(l.title) LIKE ? OR LOWER(l.mahalla_street) LIKE ? OR LOWER(l.landmark) LIKE ?)`);
      params.push(term, term, term);
    }

    const whereSql = conditions.join(' AND ');
    let rows = await query(
      `SELECT l.*, u.full_name AS owner_name, u.is_verified AS owner_verified, u.telegram_username AS owner_telegram
       FROM listings l
       JOIN users u ON u.id = l.owner_id
       WHERE ${whereSql} AND u.is_blocked = ${isPostgres ? 'FALSE' : '0'}
       ORDER BY l.is_vip DESC, l.created_at DESC
       LIMIT 100`,
      params
    );

    // Qulayliklar bo'yicha filtr (Wi-Fi, Mebel va h.k.)
    if (amenity) {
      const reqAmenities = String(amenity).split(',').map((a) => a.trim()).filter(Boolean);
      if (reqAmenities.length) {
        rows = rows.filter((row) => {
          const list = parseAmenities(row.amenities);
          return reqAmenities.every((reqA) => list.includes(reqA));
        });
      }
    }

    const enriched = await attachMediaToListings(rows);
    res.json(enriched);
  } catch (err) {
    console.error('[GET LISTINGS ERROR]', err);
    res.status(500).json({ error: 'E’lonlarni yuklashda xatolik' });
  }
});

// 2. Foydalanuvchining o'z e'lonlari
router.get('/my', authenticateToken, async (req, res) => {
  try {
    const rows = await query(
      `SELECT l.*, u.full_name AS owner_name, u.is_verified AS owner_verified
       FROM listings l
       JOIN users u ON u.id = l.owner_id
       WHERE l.owner_id = ?
       ORDER BY l.created_at DESC`,
      [req.user.id]
    );
    const enriched = await attachMediaToListings(rows);
    res.json(enriched);
  } catch (err) {
    console.error('[MY LISTINGS ERROR]', err);
    res.status(500).json({ error: 'E’lonlaringizni yuklashda xatolik' });
  }
});

// 3. Sevimlilar ro'yxati
router.get('/user/favorites', authenticateToken, async (req, res) => {
  try {
    const rows = await query(
      `SELECT l.*, u.full_name AS owner_name, u.is_verified AS owner_verified
       FROM favorites f
       JOIN listings l ON l.id = f.listing_id
       JOIN users u ON u.id = l.owner_id
       WHERE f.user_id = ?
       ORDER BY f.created_at DESC`,
      [req.user.id]
    );
    const enriched = await attachMediaToListings(rows);
    res.json(enriched);
  } catch (err) {
    console.error('[GET FAVORITES ERROR]', err);
    res.status(500).json({ error: 'Saqlanganlarni yuklashda xatolik' });
  }
});

// 4. Bitta e'lon ichki sahifasi (Detail View)
router.get('/:id', optionalAuth, async (req, res) => {
  try {
    const listingId = Number(req.params.id);
    if (!listingId) return res.status(400).json({ error: 'Noto‘g‘ri ID' });

    const row = await get(
      `SELECT l.*, u.full_name AS owner_name, u.is_verified AS owner_verified, u.telegram_username AS owner_telegram
       FROM listings l
       JOIN users u ON u.id = l.owner_id
       WHERE l.id = ?`,
      [listingId]
    );

    if (!row) return res.status(404).json({ error: 'E’lon topilmadi' });

    if (row.moderation_status !== 'approved' && req.user?.id !== row.owner_id && req.user?.role !== 'admin') {
      return res.status(403).json({ error: 'Bu e’lon hali moderatsiyadan o‘tmagan' });
    }

    await run('UPDATE listings SET views_count = views_count + 1 WHERE id = ?', [listingId]).catch(() => {});

    let isFavorited = false;
    if (req.user) {
      const fav = await get('SELECT id FROM favorites WHERE user_id = ? AND listing_id = ?', [
        req.user.id,
        listingId,
      ]);
      isFavorited = Boolean(fav);
    }

    const [enriched] = await attachMediaToListings([row]);
    res.json({ ...enriched, is_favorited: isFavorited });
  } catch (err) {
    console.error('[GET LISTING DETAIL ERROR]', err);
    res.status(500).json({ error: 'E’lonni yuklashda xatolik' });
  }
});

// 5. Telefon raqamni ko'rish (Bot/Spam himoyasi bilan)
router.post('/:id/reveal-phone', phoneRevealLimiter, async (req, res) => {
  try {
    const listingId = Number(req.params.id);
    const row = await get(
      `SELECT u.phone, u.telegram_username FROM listings l JOIN users u ON u.id = l.owner_id WHERE l.id = ?`,
      [listingId]
    );
    if (!row) return res.status(404).json({ error: 'E’lon topilmadi' });
    res.json({ phone: row.phone, telegram_username: row.telegram_username });
  } catch (err) {
    res.status(500).json({ error: 'Raqamni olishda xatolik' });
  }
});

// 6. Yangi e'lon qo'shish (KAMIDA 7 TA RASM + max 3 daqiqalik video validatsiyasi!)
router.post(
  '/',
  authenticateToken,
  (req, res, next) => {
    upload.fields([
      { name: 'images', maxCount: 20 },
      { name: 'video', maxCount: 1 },
    ])(req, res, (err) => {
      if (err) return res.status(400).json({ error: err.message });
      next();
    });
  },
  async (req, res) => {
    const uploadedMediaForRollback = [];
    try {
      const imageFiles = req.files?.images || [];
      const videoFile = req.files?.video?.[0] || null;

      // QAT'IY VALIDATSIYA: Kamida 7 ta rasm majburiy!
      if (imageFiles.length < 7) {
        return res.status(400).json({
          error: `Kamida 7 ta rasm yuklash majburiy! Hozir ${imageFiles.length} ta rasm yuklandi.`,
        });
      }
      if (imageFiles.length > 20) {
        return res.status(400).json({ error: 'Maksimum 20 ta rasm yuklash mumkin.' });
      }

      const title = sanitizeText(req.body.title, 180);
      const description = sanitizeText(req.body.description, 3000);
      const dealType = req.body.deal_type;
      const propertyType = req.body.property_type;
      const rooms = Number(req.body.rooms);
      const areaSqm = Number(req.body.area_sqm);
      const floorNumber = Number(req.body.floor_number || 1);
      const totalFloors = Number(req.body.total_floors || 1);
      const price = Number(req.body.price);
      const currency = req.body.currency === 'UZS' ? 'UZS' : 'USD';
      const isNegotiable = req.body.is_negotiable === 'true' || req.body.is_negotiable === true;
      const utilitiesIncluded = req.body.utilities_included === 'true' || req.body.utilities_included === true;
      const postedBy = req.body.posted_by === 'agent' ? 'agent' : 'owner';

      const region = sanitizeText(req.body.region, 80);
      const district = sanitizeText(req.body.district, 80);
      const mahallaStreet = sanitizeText(req.body.mahalla_street, 180);
      const landmark = sanitizeText(req.body.landmark || '', 180);
      const latitude = Number(req.body.latitude);
      const longitude = Number(req.body.longitude);

      if (!title || !DEAL_TYPES.has(dealType) || !PROPERTY_TYPES.has(propertyType)) {
        return res.status(400).json({ error: 'Sarlavha, bitim turi yoki mulk turi noto‘g‘ri.' });
      }
      if (!rooms || rooms < 1 || !areaSqm || areaSqm <= 0 || !price || price <= 0) {
        return res.status(400).json({ error: 'Xonalar soni, maydon va narx to‘g‘ri kiritilishi shart.' });
      }
      if (!region || !district || !mahallaStreet || Number.isNaN(latitude) || Number.isNaN(longitude)) {
        return res.status(400).json({ error: 'Manzil va xaritadagi nuqta (lokatsiya) majburiy.' });
      }

      let amenitiesList = [];
      try {
        const parsed = JSON.parse(req.body.amenities || '[]');
        if (Array.isArray(parsed)) {
          amenitiesList = parsed.map((a) => sanitizeText(String(a), 50)).filter(Boolean);
        }
      } catch {
        amenitiesList = [];
      }

      // 1 & 2. Rasmlarni va videoni parallel yuklash (10x tezroq!)
      const clientDur = Number(req.body.video_duration || 0);
      const imageTasks = imageFiles.map((file, i) =>
        processAndSaveImage(file).then((saved) => {
          uploadedMediaForRollback.push({ ...saved, media_type: 'image' });
          return { ...saved, sort_order: i };
        })
      );
      const videoTask = videoFile
        ? processAndSaveVideo(videoFile, clientDur).then((saved) => {
            uploadedMediaForRollback.push({ ...saved, media_type: 'video' });
            return saved;
          })
        : Promise.resolve(null);

      const [savedImages, savedVideo] = await Promise.all([
        Promise.all(imageTasks),
        videoTask,
      ]);

      // 2b. Agar to'g'ridan-to'g'ri video URL (YouTube / MP4) berilgan bo'lsa — 0.1 soniyada saqlaymiz!
      const rawVideoUrl = sanitizeText(req.body.video_url || '', 500).trim();
      if (!savedVideo && rawVideoUrl && /^https?:\/\//i.test(rawVideoUrl)) {
        savedVideo = {
          url: rawVideoUrl,
          public_id: '',
          storage_provider: 'external',
          duration_seconds: 0,
          file_size_bytes: 0,
        };
      }

      // 3. E'lonni bazaga yozish (Pending moderatsiya holatida)
      const insertListing = await run(
        `INSERT INTO listings (
          owner_id, title, description, deal_type, property_type, rooms, area_sqm,
          floor_number, total_floors, price, currency, is_negotiable, utilities_included,
          posted_by, amenities, region, district, mahalla_street, landmark,
          latitude, longitude, availability_status, moderation_status, has_video
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'available', 'pending', ?)`,
        [
          req.user.id,
          title,
          description,
          dealType,
          propertyType,
          rooms,
          areaSqm,
          floorNumber,
          totalFloors,
          price,
          currency,
          isPostgres ? isNegotiable : isNegotiable ? 1 : 0,
          isPostgres ? utilitiesIncluded : utilitiesIncluded ? 1 : 0,
          postedBy,
          JSON.stringify(amenitiesList),
          region,
          district,
          mahallaStreet,
          landmark,
          latitude,
          longitude,
          isPostgres ? Boolean(savedVideo) : savedVideo ? 1 : 0,
        ]
      );

      const listingId = insertListing.id;

      // 4. Media fayllarni listing_media jadvaliga parallel saqlash
      const mediaInserts = savedImages.map((img) =>
        run(
          `INSERT INTO listing_media (listing_id, media_type, url, public_id, storage_provider, file_size_bytes, sort_order)
           VALUES (?, 'image', ?, ?, ?, ?, ?)`,
          [listingId, img.url, img.public_id, img.storage_provider, img.file_size_bytes, img.sort_order]
        )
      );
      if (savedVideo) {
        mediaInserts.push(
          run(
            `INSERT INTO listing_media (listing_id, media_type, url, public_id, storage_provider, duration_seconds, file_size_bytes, sort_order)
             VALUES (?, 'video', ?, ?, ?, ?, ?, 99)`,
            [
              listingId,
              savedVideo.url,
              savedVideo.public_id,
              savedVideo.storage_provider,
              savedVideo.duration_seconds,
              savedVideo.file_size_bytes,
            ]
          )
        );
      }
      await Promise.all(mediaInserts);

      // 5. 4K 3D Virtual Tur & Maket konversiyasini fon rejimida (javobni kutmasdan!) boshlash
      Promise.resolve(enqueueTour3DJob({
        listingId,
        sourceVideoUrl: savedVideo?.url || '',
        videoLocalPath:
          savedVideo && savedVideo.storage_provider === 'local'
            ? path.join(UPLOAD_ROOT, savedVideo.public_id)
            : '',
        durationSeconds: savedVideo?.duration_seconds || 0,
        fallbackImages: savedImages.map((i) => i.url),
      })).catch(() => {});

      res.status(201).json({
        ok: true,
        id: listingId,
        message: 'E’loningiz muvaffaqiyatli yuborildi! 3D Maket tayyorlanmoqda va moderatsiya navbatiga qo‘shildi.',
      });
    } catch (err) {
      // Xatolik yuz bersa yuklangan rasmlarni tozalash
      if (uploadedMediaForRollback.length) {
        await deleteMediaAssets(uploadedMediaForRollback);
      }
      console.error('[CREATE LISTING ERROR]', err);
      res.status(400).json({ error: err.message || 'E’lon yaratishda xatolik' });
    }
  }
);

// 6b. Videoni e'londan keyin alohida tez yuklash (Asosiy e'lonni bloklamaydi!)
router.post(
  '/:id/video',
  authenticateToken,
  (req, res, next) => {
    upload.single('video')(req, res, (err) => {
      if (err) return res.status(400).json({ error: err.message });
      next();
    });
  },
  async (req, res) => {
    try {
      const listingId = Number(req.params.id);
      if (!listingId) return res.status(400).json({ error: 'Noto‘g‘ri e’lon ID' });

      const listing = await get('SELECT id, owner_id FROM listings WHERE id = ?', [listingId]);
      if (!listing) return res.status(404).json({ error: 'E’lon topilmadi' });
      if (listing.owner_id !== req.user.id && req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Ruxsat yo‘q' });
      }

      const rawVideoUrl = sanitizeText(req.body.video_url || '', 500).trim();
      let savedVideo = null;

      if (req.file) {
        const clientDur = Number(req.body.video_duration || 0);
        savedVideo = await processAndSaveVideo(req.file, clientDur);
      } else if (rawVideoUrl && /^https?:\/\//i.test(rawVideoUrl)) {
        savedVideo = {
          url: rawVideoUrl,
          public_id: '',
          storage_provider: 'external',
          duration_seconds: 0,
          file_size_bytes: 0,
        };
      } else {
        return res.status(400).json({ error: 'Video fayl yoki havola yuboring' });
      }

      await run(`DELETE FROM listing_media WHERE listing_id = ? AND media_type = 'video'`, [listingId]);
      await run(
        `INSERT INTO listing_media (listing_id, media_type, url, public_id, storage_provider, duration_seconds, file_size_bytes, sort_order)
         VALUES (?, 'video', ?, ?, ?, ?, ?, 99)`,
        [
          listingId,
          savedVideo.url,
          savedVideo.public_id,
          savedVideo.storage_provider,
          savedVideo.duration_seconds,
          savedVideo.file_size_bytes,
        ]
      );
      await run(
        `UPDATE listings SET has_video = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [isPostgres ? true : 1, listingId]
      );

      res.json({ ok: true, video: savedVideo });
    } catch (err) {
      console.error('[VIDEO UPLOAD ERROR]', err);
      res.status(500).json({ error: err.message || 'Video yuklashda xatolik' });
    }
  }
);

// 7. E'lon holatini o'zgartirish (Faol / Ko'rilmoqda / Band qilindi)
router.patch('/:id/status', authenticateToken, async (req, res) => {
  try {
    const listingId = Number(req.params.id);
    const status = req.body.availability_status;
    if (!AVAILABILITY_STATUSES.has(status)) {
      return res.status(400).json({ error: 'Noto‘g‘ri holat' });
    }
    const listing = await get('SELECT owner_id FROM listings WHERE id = ?', [listingId]);
    if (!listing) return res.status(404).json({ error: 'E’lon topilmadi' });
    if (listing.owner_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Faqat o‘z e’loningiz holatini o‘zgartira olasiz' });
    }

    await run('UPDATE listings SET availability_status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [
      status,
      listingId,
    ]);
    res.json({ ok: true, availability_status: status });
  } catch (err) {
    res.status(500).json({ error: 'Holatni yangilashda xatolik' });
  }
});

// 8. E'lonni o'chirish (Bulut/diskdagi 7+ rasm va videoni ham avtomatik o'chiradi!)
router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const listingId = Number(req.params.id);
    const listing = await get('SELECT owner_id FROM listings WHERE id = ?', [listingId]);
    if (!listing) return res.status(404).json({ error: 'E’lon topilmadi' });
    if (listing.owner_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Ruxsat yo‘q' });
    }

    const mediaRows = await query(
      'SELECT media_type, public_id, storage_provider FROM listing_media WHERE listing_id = ?',
      [listingId]
    );
    await deleteMediaAssets(mediaRows);
    await run('DELETE FROM listings WHERE id = ?', [listingId]);

    res.json({ ok: true, deleted_media_count: mediaRows.length });
  } catch (err) {
    console.error('[DELETE LISTING ERROR]', err);
    res.status(500).json({ error: 'E’lonni o‘chirishda xatolik' });
  }
});

// 9. Sevimlilarga qo'shish / olish
router.post('/:id/favorite', authenticateToken, async (req, res) => {
  try {
    const listingId = Number(req.params.id);
    const existing = await get('SELECT id FROM favorites WHERE user_id = ? AND listing_id = ?', [
      req.user.id,
      listingId,
    ]);
    if (existing) {
      await run('DELETE FROM favorites WHERE id = ?', [existing.id]);
      return res.json({ favorited: false });
    }
    await run('INSERT INTO favorites (user_id, listing_id) VALUES (?, ?)', [req.user.id, listingId]);
    res.json({ favorited: true });
  } catch (err) {
    res.status(500).json({ error: 'Saqlashda xatolik' });
  }
});

// 10. Shikoyat qilish (Fake e'lon)
router.post('/:id/report', authenticateToken, async (req, res) => {
  try {
    const listingId = Number(req.params.id);
    const reason = sanitizeText(req.body.reason || 'Soxta e’lon', 80);
    const details = sanitizeText(req.body.details || '', 500);
    await run(
      'INSERT INTO reports (listing_id, reporter_id, reason, details) VALUES (?, ?, ?, ?)',
      [listingId, req.user.id, reason, details]
    );
    res.status(201).json({ ok: true, message: 'Shikoyatingiz administratorga yuborildi.' });
  } catch (err) {
    res.status(500).json({ error: 'Shikoyat yuborishda xatolik' });
  }
});

module.exports = router;
