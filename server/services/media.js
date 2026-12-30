const fs = require('fs');
const path = require('path');
const multer = require('multer');
const sharp = require('sharp');
const { v4: uuidv4 } = require('uuid');
const cloudinary = require('cloudinary').v2;

const MAX_IMAGE_SIZE = 15 * 1024 * 1024; // 15 MB per image before WebP compression
const MAX_VIDEO_SIZE = 100 * 1024 * 1024; // 100 MB max video
const MAX_VIDEO_DURATION = 180; // 3 daqiqa = 180 soniya

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);
const ALLOWED_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'video/x-m4v',
  'video/3gpp',
  'video/mpeg',
  'video/ogg',
  'application/octet-stream', // some mobile browsers send this for .mov/.mp4
]);
const ALLOWED_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.heic', '.mp4', '.mov', '.webm', '.m4v', '.3gp', '.ogv']);

const UPLOAD_ROOT = path.join(__dirname, '..', 'uploads');
const IMG_DIR = path.join(UPLOAD_ROOT, 'images');
const VID_DIR = path.join(UPLOAD_ROOT, 'videos');
const TMP_DIR = path.join(UPLOAD_ROOT, 'tmp');

fs.mkdirSync(IMG_DIR, { recursive: true });
fs.mkdirSync(VID_DIR, { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });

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

// Disk storage prevents Render 512MB OOM crashes on large video uploads!
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, TMP_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || (file.fieldname === 'video' ? '.mp4' : '.jpg');
    cb(null, `${uuidv4()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_VIDEO_SIZE,
    files: 21, // max 20 rasm + 1 video
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXTS.has(ext)) {
      return cb(new Error(`Taqiqlangan fayl kengaytmasi: ${ext}. Faqat JPG, PNG, WEBP, MP4, MOV, WebM ruxsat etiladi.`));
    }
    if (file.fieldname === 'images') {
      if (!ALLOWED_IMAGE_MIMES.has(file.mimetype) && !file.mimetype.startsWith('image/')) {
        return cb(new Error(`Rasm formati noto‘g‘ri (${file.mimetype}). Faqat JPEG, PNG, WEBP.`));
      }
      return cb(null, true);
    }
    if (file.fieldname === 'video') {
      if (!ALLOWED_VIDEO_MIMES.has(file.mimetype) && !file.mimetype.startsWith('video/')) {
        return cb(new Error(`Video formati noto‘g‘ri (${file.mimetype}). Faqat MP4, MOV, WebM.`));
      }
      return cb(null, true);
    }
    return cb(new Error('Noma’lum fayl maydoni'));
  },
});

async function safeUnlink(filePath) {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) await fs.promises.unlink(filePath);
  } catch (_) {}
}

// Read MP4/MOV duration cleanly by scanning only header/footer chunks (zero RAM spike!)
async function parseMp4DurationSecondsFromFile(filePath) {
  try {
    const stat = await fs.promises.stat(filePath);
    const fd = await fs.promises.open(filePath, 'r');
    try {
      const scanChunk = (buf) => {
        const idx = buf.indexOf(Buffer.from('mvhd'));
        if (idx === -1 || idx + 24 >= buf.length) return null;
        const version = buf[idx + 4];
        if (version === 0) {
          const timescale = buf.readUInt32BE(idx + 16);
          const duration = buf.readUInt32BE(idx + 20);
          if (timescale > 0) return Math.round(duration / timescale);
        } else if (version === 1 && idx + 36 < buf.length) {
          const timescale = buf.readUInt32BE(idx + 24);
          const durationHigh = buf.readUInt32BE(idx + 28);
          const durationLow = buf.readUInt32BE(idx + 32);
          const duration = durationHigh * 4294967296 + durationLow;
          if (timescale > 0) return Math.round(duration / timescale);
        }
        return null;
      };

      const chunkSize = Math.min(256 * 1024, stat.size);
      const head = Buffer.alloc(chunkSize);
      await fd.read(head, 0, chunkSize, 0);
      const headDur = scanChunk(head);
      if (headDur !== null) return headDur;

      if (stat.size > chunkSize) {
        const tail = Buffer.alloc(chunkSize);
        await fd.read(tail, 0, chunkSize, stat.size - chunkSize);
        const tailDur = scanChunk(tail);
        if (tailDur !== null) return tailDur;
      }
    } finally {
      await fd.close();
    }
  } catch {
    return null;
  }
  return null;
}

// Accept either a Multer file object (with .path) OR a raw Buffer (backwards compatible)
async function processAndSaveImage(fileOrBuffer) {
  const isPathObj = fileOrBuffer && typeof fileOrBuffer === 'object' && typeof fileOrBuffer.path === 'string';
  const input = isPathObj ? fileOrBuffer.path : fileOrBuffer;
  const size = isPathObj ? fileOrBuffer.size : (fileOrBuffer ? fileOrBuffer.length : 0);

  if (size > MAX_IMAGE_SIZE) {
    if (isPathObj) await safeUnlink(fileOrBuffer.path);
    throw new Error('Rasm hajmi 15 MB dan oshmasligi kerak');
  }

  try {
    const webpBuffer = await sharp(input)
      .rotate()
      .resize({ width: 1280, height: 960, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 78, effort: 2 })
      .toBuffer();

    if (useCloudinary) {
      return await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Cloudinary rasm yuklash vaqti tugadi')), 35000);
        const stream = cloudinary.uploader.upload_stream(
          { folder: 'uygo/listings/images', format: 'webp', resource_type: 'image', timeout: 35000 },
          (err, result) => {
            clearTimeout(timer);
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
  } finally {
    if (isPathObj) await safeUnlink(fileOrBuffer.path);
  }
}

// Stream video directly from disk to Cloudinary or move into /uploads/videos (<=100MB, <=180s)
async function processAndSaveVideo(file, clientDurationSec = 0) {
  const tmpPath = file.path;
  try {
    if (file.size > MAX_VIDEO_SIZE) {
      throw new Error('Video hajmi maksimal 100 MB dan oshmasligi kerak');
    }

    const parsedDuration = tmpPath ? await parseMp4DurationSecondsFromFile(tmpPath) : null;
    const effectiveDuration = parsedDuration ?? Number(clientDurationSec || 0);

    if (effectiveDuration > MAX_VIDEO_DURATION) {
      throw new Error(`Video davomiyligi maksimal 3 daqiqa (180 soniya) bo‘lishi kerak. Sizning video: ${effectiveDuration} soniya.`);
    }

    if (useCloudinary) {
      try {
        const result = await cloudinary.uploader.upload(tmpPath, {
          folder: 'uygo/listings/videos',
          resource_type: 'video',
          chunk_size: 6000000,
          timeout: 60000,
        });
        const actualDur = Math.round(result.duration || effectiveDuration);
        if (actualDur > MAX_VIDEO_DURATION) {
          cloudinary.uploader.destroy(result.public_id, { resource_type: 'video' }).catch(() => {});
          throw new Error(`Video davomiyligi 180 soniyadan oshdi (${actualDur}s).`);
        }
        return {
          url: result.secure_url,
          public_id: result.public_id,
          storage_provider: 'cloudinary',
          duration_seconds: actualDur,
          file_size_bytes: file.size,
        };
      } catch (cloudErr) {
        if (cloudErr.message && cloudErr.message.includes('180')) throw cloudErr;
        console.warn('[CLOUDINARY VIDEO FALLBACK -> LOCAL]:', cloudErr.message);
      }
    }

    const ext = path.extname(file.originalname || '.mp4').toLowerCase() || '.mp4';
    const filename = `${uuidv4()}${ext}`;
    const filepath = path.join(VID_DIR, filename);
    if (tmpPath) {
      try {
        await fs.promises.rename(tmpPath, filepath);
      } catch {
        await fs.promises.copyFile(tmpPath, filepath);
        await safeUnlink(tmpPath);
      }
    } else if (file.buffer) {
      await fs.promises.writeFile(filepath, file.buffer);
    }

    return {
      url: `/uploads/videos/${filename}`,
      public_id: `videos/${filename}`,
      storage_provider: 'local',
      duration_seconds: effectiveDuration,
      file_size_bytes: file.size,
    };
  } finally {
    if (tmpPath) await safeUnlink(tmpPath);
  }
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
