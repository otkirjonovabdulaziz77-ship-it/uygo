const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const isPostgres = Boolean(process.env.DATABASE_URL);
let query, run, get, initDB, pool;

if (isPostgres) {
  const { Pool } = require('pg');
  const rawUrl = (process.env.DATABASE_URL || '').trim();
  pool = new Pool({
    connectionString: rawUrl,
    ssl: process.env.PG_SSL_DISABLE === 'true' ? false : { rejectUnauthorized: false },
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000,
  });

  pool.on('error', (err) => {
    console.error('[PG POOL ERROR]', err.message);
  });

  const translateSql = (sql) => {
    let i = 0;
    return sql.replace(/\?/g, () => `$${++i}`);
  };

  query = async (sql, params = []) => {
    const res = await pool.query(translateSql(sql), params);
    return res.rows;
  };

  run = async (sql, params = []) => {
    const pgSql = translateSql(sql);
    const isInsert = pgSql.trim().toUpperCase().startsWith('INSERT');
    const finalSql = isInsert && !/RETURNING\s+/i.test(pgSql) ? `${pgSql} RETURNING *` : pgSql;
    const res = await pool.query(finalSql, params);
    return { id: res.rows[0]?.id ?? null, changes: res.rowCount };
  };

  get = async (sql, params = []) => {
    const rows = await query(sql, params);
    return rows[0] || null;
  };

  initDB = async () => {
    const schemaPath = path.join(__dirname, 'schema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    const statements = schemaSql
      .split(';')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    for (let idx = 0; idx < statements.length; idx++) {
      await pool.query(statements[idx]);
    }

    await pool.query(`ALTER TABLE listings ADD COLUMN IF NOT EXISTS has_3d_tour BOOLEAN NOT NULL DEFAULT FALSE`).catch(() => {});
    await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT DEFAULT ''`).catch(() => {});
    await pool.query(`ALTER TABLE users ALTER COLUMN phone TYPE VARCHAR(60)`).catch(() => {});
    await seedAdmin();
    console.log('✅ PostgreSQL ma’lumotlar bazasi va barcha jadvallar tayyor.');
  };
} else {
  const sqlite3 = require('sqlite3').verbose();
  const dbPath = path.join(__dirname, 'uygo.db');
  const sqlite = new sqlite3.Database(dbPath);

  query = (sql, params = []) =>
    new Promise((resolve, reject) => {
      sqlite.all(sql, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });

  run = (sql, params = []) =>
    new Promise((resolve, reject) => {
      sqlite.run(sql, params, function (err) {
        if (err) reject(err);
        else resolve({ id: this.lastID, changes: this.changes });
      });
    });

  get = (sql, params = []) =>
    new Promise((resolve, reject) => {
      sqlite.get(sql, params, (err, row) => {
        if (err) reject(err);
        else resolve(row || null);
      });
    });

  initDB = async () => {
    const stmts = [
      `PRAGMA foreign_keys = ON;`,
      `PRAGMA journal_mode = WAL;`,
      `PRAGMA synchronous = NORMAL;`,
      `CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        full_name TEXT NOT NULL,
        phone TEXT UNIQUE NOT NULL,
        password_hash TEXT DEFAULT '',
        role TEXT NOT NULL DEFAULT 'seeker' CHECK (role IN ('seeker', 'owner', 'admin')),
        active_mode TEXT NOT NULL DEFAULT 'seeker' CHECK (active_mode IN ('seeker', 'owner')),
        telegram_chat_id TEXT DEFAULT '',
        telegram_username TEXT DEFAULT '',
        is_verified INTEGER NOT NULL DEFAULT 0,
        is_blocked INTEGER NOT NULL DEFAULT 0,
        blacklist_reason TEXT DEFAULT '',
        refresh_token_hash TEXT DEFAULT '',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );`,
      `CREATE TABLE IF NOT EXISTS otp_codes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        phone TEXT NOT NULL,
        code_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'seeker',
        full_name TEXT NOT NULL DEFAULT '',
        attempts INTEGER NOT NULL DEFAULT 0,
        is_used INTEGER NOT NULL DEFAULT 0,
        expires_at INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );`,
      `CREATE TABLE IF NOT EXISTS listings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        deal_type TEXT NOT NULL CHECK (deal_type IN ('sale_cash', 'sale_mortgage', 'rent_monthly', 'rent_daily')),
        property_type TEXT NOT NULL CHECK (property_type IN ('apartment', 'house_cottage', 'new_building', 'commercial')),
        rooms INTEGER NOT NULL,
        area_sqm REAL NOT NULL,
        floor_number INTEGER DEFAULT 1,
        total_floors INTEGER DEFAULT 1,
        price REAL NOT NULL,
        currency TEXT NOT NULL DEFAULT 'USD' CHECK (currency IN ('UZS', 'USD')),
        is_negotiable INTEGER NOT NULL DEFAULT 1,
        utilities_included INTEGER NOT NULL DEFAULT 0,
        posted_by TEXT NOT NULL DEFAULT 'owner' CHECK (posted_by IN ('owner', 'agent')),
        amenities TEXT NOT NULL DEFAULT '[]',
        region TEXT NOT NULL,
        district TEXT NOT NULL,
        mahalla_street TEXT NOT NULL,
        landmark TEXT DEFAULT '',
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        availability_status TEXT NOT NULL DEFAULT 'available' CHECK (availability_status IN ('available', 'viewing', 'booked')),
        moderation_status TEXT NOT NULL DEFAULT 'pending' CHECK (moderation_status IN ('pending', 'approved', 'rejected')),
        rejection_reason TEXT DEFAULT '',
        is_vip INTEGER NOT NULL DEFAULT 0,
        vip_until DATETIME DEFAULT NULL,
        views_count INTEGER NOT NULL DEFAULT 0,
        has_video INTEGER NOT NULL DEFAULT 0,
        has_3d_tour INTEGER NOT NULL DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );`,
      `CREATE TABLE IF NOT EXISTS listing_media (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
        media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video')),
        url TEXT NOT NULL,
        public_id TEXT DEFAULT '',
        storage_provider TEXT NOT NULL DEFAULT 'local',
        duration_seconds INTEGER DEFAULT 0,
        file_size_bytes INTEGER DEFAULT 0,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );`,
      `CREATE TABLE IF NOT EXISTS favorites (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (user_id, listing_id)
      );`,
      `CREATE TABLE IF NOT EXISTS reports (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
        reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        reason TEXT NOT NULL,
        details TEXT DEFAULT '',
        status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );`,
      `CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL DEFAULT ''
      );`,
      `CREATE TABLE IF NOT EXISTS virtual_tours_3d (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        listing_id INTEGER UNIQUE NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
        status TEXT NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'ready', 'failed')),
        progress INTEGER NOT NULL DEFAULT 0,
        quality_profile TEXT NOT NULL DEFAULT '4K_ULTRA',
        source_video_url TEXT DEFAULT '',
        rooms_json TEXT NOT NULL DEFAULT '[]',
        error_message TEXT DEFAULT '',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );`,
      `CREATE INDEX IF NOT EXISTS idx_listings_mod_vip ON listings (moderation_status, is_vip, created_at);`,
      `CREATE INDEX IF NOT EXISTS idx_listings_search ON listings (deal_type, property_type, region, district, rooms);`,
      `CREATE INDEX IF NOT EXISTS idx_listing_media_lid ON listing_media (listing_id);`
    ];

    for (const s of stmts) {
      await run(s);
    }
    await run(`ALTER TABLE users ADD COLUMN password_hash TEXT DEFAULT ''`).catch(() => {});
    await seedAdmin();
    console.log('✅ SQLite (lokal) ma’lumotlar bazasi tayyor:', dbPath);
  };
}

async function seedAdmin() {
  const adminPhone = process.env.ADMIN_PHONE || '+998900000000';
  const existing = await get('SELECT id FROM users WHERE phone = ?', [adminPhone]);
  if (!existing) {
    await run(
      `INSERT INTO users (full_name, phone, role, active_mode, is_verified) VALUES (?, ?, 'admin', 'owner', ?)`,
      ['UyGo Admin', adminPhone, isPostgres ? true : 1]
    );
  }
  const support = await get('SELECT key FROM app_settings WHERE key = ?', ['support_phone']);
  if (!support) {
    await run('INSERT INTO app_settings (key, value) VALUES (?, ?)', ['support_phone', '+998 71 200 00 00']);
  }
}

module.exports = {
  isPostgres,
  query,
  run,
  get,
  initDB,
};
