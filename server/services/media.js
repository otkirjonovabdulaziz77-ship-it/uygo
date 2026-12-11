const fs = require('fs');
const path = require('path');
const multer = require('multer');
const sharp = require('sharp');
const { v4: uuidv4 } = require('uuid');
const cloudinary = require('cloudinary').v2;

const MAX_IMAGE_SIZE = 15 * 1024 * 1024; // 15 MB per image before WebP compression
const MAX_VIDEO_SIZE = 100 * 1024 * 1024; // 100 MB max video
const MAX_VIDEO_DURATION = 180; // 3 daqiqa = 180 soniya

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/quicktime']);
const ALLOWED_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.mp4', '.mov']);

const UPLOAD_ROOT = path.join(__dirname, '..', 'uploads');
const IMG_DIR = path.join(UPLOAD_ROOT, 'images');
const VID_DIR = path.join(UPLOAD_ROOT, 'videos');

fs.mkdirSync(IMG_DIR, { recursive: true });
fs.mkdirSync(VID_DIR, { recursive: true });

const useCloudinary = Boolean(
  process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
);

if (useCloudinary) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
  console.log('☁️  Media Storage: Cloudinary CDN faol');
} else {
  console.log('💾 Media Storage: Lokal /uploads (Production uchun Cloudinary .env ni to‘ldiring)');
}

// Zararli fayllarni (.exe, .sh, .php va h.k.) qat'iy bloklaydigan Multer filtri
const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_VIDEO_SIZE,
    files: 21, // max 20 rasm + 1 video
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXTS.has(ext)) {
      return cb(new Error(`Taqiqlangan fayl kengaytmasi: ${ext}. Faqat JPG, PNG, WEBP, MP4, MOV ruxsat etiladi.`));
    }
    if (file.fieldname === 'images') {
      if (!ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
        return cb(new Error(`Rasm formati noto‘g‘ri (${file.mimetype}). Faqat JPEG, PNG, WEBP.`));
      }
      return cb(null, true);
    }
    if (file.fieldname === 'video') {
      if (!ALLOWED_VIDEO_MIMES.has(file.mimetype)) {
        return cb(new Error(`Video formati noto‘g‘ri (${file.mimetype}). Faqat MP4 yoki MOV.`));
      }
      return cb(null, true);
    }
    return cb(new Error('Noma’lum fayl maydoni'));
  },
});

// MP4 / MOV mvhd atomidan haqiqiy video davomiyligini (soniyada) o'qish
function parseMp4DurationSeconds(buffer) {
  try {
    const idx = buffer.indexOf(Buffer.from('mvhd'));
    if (idx === -1 || idx + 24 >= buffer.length) return null;
    const version = buffer[idx + 4];
    if (version === 0) {
      const timescale = buffer.readUInt32BE(idx + 16);
      const duration = buffer.readUInt32BE(idx + 20);
      if (timescale > 0) return Math.round(duration / timescale);
    } else if (version === 1 && idx + 36 < buffer.length) {
      const timescale = buffer.readUInt32BE(idx + 24);
      const durationHigh = buffer.readUInt32BE(idx + 28);
      const durationLow = buffer.readUInt32BE(idx + 32);
      const duration = durationHigh * 4294967296 + durationLow;
      if (timescale > 0) return Math.round(duration / timescale);
    }
  } catch {
    return null;
  }
  return null;
}

// Rasmni WebP formatga siqish va saqlash
async function processAndSaveImage(fileBuffer) {
  if (fileBuffer.length > MAX_IMAGE_SIZE) {
    throw new Error('Rasm hajmi 15 MB dan oshmasligi kerak');
  }

  const webpBuffer = await sharp(fileBuffer)
    .rotate()
    .resize({ width: 1600, height: 1200, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();

  if (useCloudinary) {
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder: 'uygo/listings/images', format: 'webp', resource_type: 'image' },
        (err, result) => {
          if (err) return reject(err);
          resolve({
            url: result.secure_url,
            public_id: result.public_id,
            storage_provider: 'cloudinary',
            file_size_bytes: webpBuffer.length,
          });
        }
      );
      stream.end(webpBuffer);
    });
  }

  const filename = `${uuidv4()}.webp`;
  const filepath = path.join(IMG_DIR, filename);
  await fs.promises.writeFile(filepath, webpBuffer);
  return {
    url: `/uploads/images/${filename}`,
    public_id: `images/${filename}`,
    storage_provider: 'local',
    file_size_bytes: webpBuffer.length,
  };
}

// Videoni tekshirish (<=100MB, <=180s) va saqlash
async function processAndSaveVideo(file, clientDurationSec = 0) {
  if (file.size > MAX_VIDEO_SIZE) {
    throw new Error('Video hajmi maksimal 100 MB dan oshmasligi kerak');
  }

  const parsedDuration = parseMp4DurationSeconds(file.buffer);
  const effectiveDuration = parsedDuration ?? Number(clientDurationSec || 0);

  if (effectiveDuration > MAX_VIDEO_DURATION) {
    throw new Error(`Video davomiyligi maksimal 3 daqiqa (180 soniya) bo‘lishi kerak. Sizning video: ${effectiveDuration} soniya.`);
  }

  if (useCloudinary) {
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder: 'uygo/listings/videos', resource_type: 'video' },
        (err, result) => {
          if (err) return reject(err);
          const actualDur = Math.round(result.duration || effectiveDuration);
          if (actualDur > MAX_VIDEO_DURATION) {
            cloudinary.uploader.destroy(result.public_id, { resource_type: 'video' }).catch(() => {});
            return reject(new Error(`Video davomiyligi 180 soniyadan oshdi (${actualDur}s).`));
          }
          resolve({
            url: result.secure_url,
            public_id: result.public_id,
            storage_provider: 'cloudinary',
            duration_seconds: actualDur,
            file_size_bytes: file.size,
          });
        }
      );
      stream.end(file.buffer);
    });
  }

  const ext = path.extname(file.originalname || '.mp4').toLowerCase() || '.mp4';
  const filename = `${uuidv4()}${ext}`;
  const filepath = path.join(VID_DIR, filename);
  await fs.promises.writeFile(filepath, file.buffer);
  return {
    url: `/uploads/videos/${filename}`,
    public_id: `videos/${filename}`,
    storage_provider: 'local',
    duration_seconds: effectiveDuration,
    file_size_bytes: file.size,
  };
}

// E'lon o'chirilganda unga tegishli barcha rasm va videolarni bulutdan/diskdan o'chirish
async function deleteMediaAssets(mediaRows = []) {
  for (const m of mediaRows) {
    try {
      if (m.storage_provider === 'cloudinary' && m.public_id) {
        await cloudinary.uploader.destroy(m.public_id, {
          resource_type: m.media_type === 'video' ? 'video' : 'image',
        });
      } else if (m.storage_provider === 'local' && m.public_id) {
        const localPath = path.join(UPLOAD_ROOT, m.public_id);
        if (fs.existsSync(localPath)) {
          await fs.promises.unlink(localPath);
        }
      }
    } catch (err) {
      console.error('[MEDIA DELETE ERROR]', m.public_id, err.message);
    }
  }
}

module.exports = {
  upload,
  UPLOAD_ROOT,
  processAndSaveImage,
  processAndSaveVideo,
  deleteMediaAssets,
  MAX_VIDEO_DURATION,
  MAX_VIDEO_SIZE,
};
