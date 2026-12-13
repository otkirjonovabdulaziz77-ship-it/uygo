const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { v4: uuidv4 } = require('uuid');
const cloudinary = require('cloudinary').v2;
const { get, run, query, isPostgres } = require('../db');

const TOUR_ROOT = path.join(__dirname, '..', 'uploads', 'tours3d');
fs.mkdirSync(TOUR_ROOT, { recursive: true });

const useCloudinary = Boolean(
  process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
);

const DEFAULT_ROOMS = [
  { name: 'Mehmonxona', pos: { x: 0, y: 0, z: 0, w: 6, h: 3, d: 5 }, color: '#3b82f6' },
  { name: 'Oshxona', pos: { x: 5.5, y: 0, z: 0, w: 4.5, h: 3, d: 4.5 }, color: '#10b981' },
  { name: 'Yotoqxona', pos: { x: 0, y: 0, z: -5.2, w: 5, h: 3, d: 4.8 }, color: '#8b5cf6' },
  { name: 'Hammom', pos: { x: 5.2, y: 0, z: -4.8, w: 3.4, h: 3, d: 3.4 }, color: '#06b6d4' },
  { name: 'Hovli / Balkon', pos: { x: -5.5, y: 0, z: 0, w: 4.5, h: 2.2, d: 5 }, color: '#f59e0b' },
];

// FFmpeg mavjudligini tekshirish
function checkFfmpegAvailable() {
  return new Promise((resolve) => {
    const proc = spawn('ffmpeg', ['-version']);
    proc.on('error', () => resolve(false));
    proc.on('close', (code) => resolve(code === 0));
  });
}

// FFmpeg orqali videodan sifatni yo'qotmasdan kadr ajratish (4K va 1080p)
function extractFrameWithFfmpeg(videoPath, timestampSec, outPath, maxWidth) {
  return new Promise((resolve, reject) => {
    const args = [
      '-y',
      '-ss', String(timestampSec),
      '-i', videoPath,
      '-frames:v', '1',
      '-vf', `scale='min(${maxWidth},iw)':-2`,
      '-q:v', '2', // Ultra-HD minimal loss JPEG quality
      outPath,
    ];
    const proc = spawn('ffmpeg', args);
    let stderr = '';
    proc.stderr.on('data', (d) => { stderr += d.toString(); });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0 && fs.existsSync(outPath)) resolve(outPath);
      else reject(new Error(`FFmpeg xatolik (${code}): ${stderr.slice(-200)}`));
    });
  });
}

async function uploadTourFrame(localPath, listingId, label) {
  if (useCloudinary) {
    const result = await cloudinary.uploader.upload(localPath, {
      folder: `uygo/tours3d/${listingId}`,
      public_id: `${label}_${uuidv4().slice(0, 8)}`,
      resource_type: 'image',
      quality: 'auto:best',
    });
    fs.unlink(localPath, () => {});
    return result.secure_url;
  }
  const rel = path.relative(path.join(__dirname, '..', 'uploads'), localPath).replace(/\\/g, '/');
  return `/uploads/${rel}`;
}

// Xonalar o'rtasidagi 3D o'tish nuqtalarini (Waypoints) avtomatik yaratish
function buildConnectedRooms(frameEntries) {
  return frameEntries.map((entry, idx) => {
    const preset = DEFAULT_ROOMS[idx % DEFAULT_ROOMS.length];
    const roomId = `room_${idx + 1}`;
    const waypoints = [];

    if (idx + 1 < frameEntries.length) {
      const nextPreset = DEFAULT_ROOMS[(idx + 1) % DEFAULT_ROOMS.length];
      waypoints.push({
        target_room_id: `room_${idx + 2}`,
        label: nextPreset.name,
        yaw: 0,
        pitch: -12,
        distance: 4.5,
      });
    }
    if (idx - 1 >= 0) {
      const prevPreset = DEFAULT_ROOMS[(idx - 1) % DEFAULT_ROOMS.length];
      waypoints.push({
        target_room_id: `room_${idx}`,
        label: prevPreset.name,
        yaw: 180,
        pitch: -12,
        distance: 4.5,
      });
    }

    return {
      id: roomId,
      name: preset.name,
      color: preset.color,
      panorama_4k_url: entry.url4k,
      panorama_1080p_url: entry.url1080p,
      thumbnail_url: entry.url1080p,
      initial_yaw: 0,
      initial_pitch: 0,
      maket_position: preset.pos,
      waypoints,
    };
  });
}

// Asinxron navbat (Queue) — server javobini bloklamaydi
const jobQueue = [];
let isProcessing = false;

async function processNextJob() {
  if (isProcessing || jobQueue.length === 0) return;
  isProcessing = true;
  const job = jobQueue.shift();

  try {
    await runTour3DConversion(job);
  } catch (err) {
    console.error(`[3D WORKER ERROR] listing #${job.listingId}:`, err.message);
    await run(
      `UPDATE virtual_tours_3d SET status = 'failed', error_message = ?, updated_at = CURRENT_TIMESTAMP WHERE listing_id = ?`,
      [err.message.slice(0, 400), job.listingId]
    ).catch(() => {});
  } finally {
    isProcessing = false;
    if (jobQueue.length > 0) setImmediate(processNextJob);
  }
}

async function runTour3DConversion({ listingId, videoLocalPath, durationSeconds, fallbackImages = [] }) {
  const dir = path.join(TOUR_ROOT, String(listingId));
  fs.mkdirSync(dir, { recursive: true });

  const hasFfmpeg = await checkFfmpegAvailable();
  const canUseVideo = hasFfmpeg && videoLocalPath && fs.existsSync(videoLocalPath);

  await run(
    `UPDATE virtual_tours_3d SET status = 'processing', progress = 15, updated_at = CURRENT_TIMESTAMP WHERE listing_id = ?`,
    [listingId]
  );

  const frameEntries = [];

  if (canUseVideo) {
    const dur = Math.max(5, Number(durationSeconds || 30));
    const roomCount = Math.min(5, Math.max(3, Math.floor(dur / 10)));
    const step = dur / (roomCount + 1);

    for (let i = 0; i < roomCount; i++) {
      const ts = Math.max(1, Math.round(step * (i + 1)));
      const file4k = path.join(dir, `room_${i + 1}_4k.jpg`);
      const file1080 = path.join(dir, `room_${i + 1}_1080p.jpg`);

      await extractFrameWithFfmpeg(videoLocalPath, ts, file4k, 3840);
      await extractFrameWithFfmpeg(videoLocalPath, ts, file1080, 1920);

      const url4k = await uploadTourFrame(file4k, listingId, `room_${i + 1}_4k`);
      const url1080p = await uploadTourFrame(file1080, listingId, `room_${i + 1}_1080p`);
      frameEntries.push({ url4k, url1080p });

      const pct = 15 + Math.round(((i + 1) / roomCount) * 75);
      await run(
        `UPDATE virtual_tours_3d SET progress = ?, updated_at = CURRENT_TIMESTAMP WHERE listing_id = ?`,
        [pct, listingId]
      );
    }
  } else {
    // FFmpeg o'rnatilmagan muhitda (masalan Render Free) — e'lonning 7+ rasmlaridan 3D sahna va maket yaratiladi
    let imgs = fallbackImages;
    if (!imgs.length) {
      const rows = await query(
        `SELECT url FROM listing_media WHERE listing_id = ? AND media_type = 'image' ORDER BY sort_order ASC LIMIT 5`,
        [listingId]
      );
      imgs = rows.map((r) => r.url);
    }
    const chosen = imgs.slice(0, 5);
    if (!chosen.length) {
      throw new Error('3D Maket yaratish uchun video (FFmpeg) yoki rasmlar topilmadi.');
    }
    for (const url of chosen) {
      frameEntries.push({ url4k: url, url1080p: url });
    }
  }

  const rooms = buildConnectedRooms(frameEntries);
  const roomsJson = JSON.stringify(rooms);

  await run(
    `UPDATE virtual_tours_3d
     SET status = 'ready', progress = 100, rooms_json = ?, error_message = '', updated_at = CURRENT_TIMESTAMP
     WHERE listing_id = ?`,
    [roomsJson, listingId]
  );

  await run(
    `UPDATE listings SET has_3d_tour = ? WHERE id = ?`,
    [isPostgres ? true : 1, listingId]
  ).catch(() => {});

  console.log(`🧊 [3D WORKER] E’lon #${listingId} uchun 4K 3D Virtual Tur tayyor (${rooms.length} xona, FFmpeg: ${canUseVideo ? 'ha' : 'fallback'}).`);
}

async function enqueueTour3DJob({ listingId, sourceVideoUrl = '', videoLocalPath = '', durationSeconds = 0, fallbackImages = [] }) {
  const existing = await get('SELECT id FROM virtual_tours_3d WHERE listing_id = ?', [listingId]);
  if (existing) {
    await run(
      `UPDATE virtual_tours_3d SET status = 'processing', progress = 5, source_video_url = ?, error_message = '', updated_at = CURRENT_TIMESTAMP WHERE listing_id = ?`,
      [sourceVideoUrl, listingId]
    );
  } else {
    await run(
      `INSERT INTO virtual_tours_3d (listing_id, status, progress, source_video_url, quality_profile, rooms_json)
       VALUES (?, 'processing', 5, ?, '4K_ULTRA', '[]')`,
      [listingId, sourceVideoUrl]
    );
  }

  jobQueue.push({ listingId, videoLocalPath, durationSeconds, fallbackImages });
  setImmediate(processNextJob);
}

module.exports = {
  enqueueTour3DJob,
  checkFfmpegAvailable,
  TOUR_ROOT,
};
