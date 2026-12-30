-- UyGo — PostgreSQL Database Schema
-- Barcha jadvallar: users, otp_codes, listings, listing_media, favorites, reports, app_settings

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    phone VARCHAR(60) UNIQUE NOT NULL,
    password_hash TEXT DEFAULT '',
    role VARCHAR(20) NOT NULL DEFAULT 'seeker' CHECK (role IN ('seeker', 'owner', 'admin')),
    active_mode VARCHAR(20) NOT NULL DEFAULT 'seeker' CHECK (active_mode IN ('seeker', 'owner')),
    telegram_chat_id VARCHAR(64) DEFAULT '',
    telegram_username VARCHAR(64) DEFAULT '',
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    is_blocked BOOLEAN NOT NULL DEFAULT FALSE,
    blacklist_reason TEXT DEFAULT '',
    refresh_token_hash TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_phone ON users (phone);
CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);
CREATE INDEX IF NOT EXISTS idx_users_telegram_chat_id ON users (telegram_chat_id) WHERE telegram_chat_id <> '';

CREATE TABLE IF NOT EXISTS otp_codes (
    id SERIAL PRIMARY KEY,
    phone VARCHAR(20) NOT NULL,
    code_hash VARCHAR(128) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'seeker',
    full_name VARCHAR(120) NOT NULL DEFAULT '',
    attempts INTEGER NOT NULL DEFAULT 0,
    is_used BOOLEAN NOT NULL DEFAULT FALSE,
    expires_at BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_otp_phone_active ON otp_codes (phone, is_used, expires_at DESC);

CREATE TABLE IF NOT EXISTS listings (
    id SERIAL PRIMARY KEY,
    owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(180) NOT NULL,
    description TEXT NOT NULL DEFAULT '',

    -- A. Asosiy parametrlar
    deal_type VARCHAR(20) NOT NULL CHECK (deal_type IN ('sale_cash', 'sale_mortgage', 'rent_monthly', 'rent_daily')),
    property_type VARCHAR(30) NOT NULL CHECK (property_type IN ('apartment', 'house_cottage', 'new_building', 'commercial')),
    rooms INTEGER NOT NULL CHECK (rooms >= 1 AND rooms <= 20),
    area_sqm NUMERIC(10, 2) NOT NULL CHECK (area_sqm > 0),
    floor_number INTEGER DEFAULT 1,
    total_floors INTEGER DEFAULT 1,
    price NUMERIC(16, 2) NOT NULL CHECK (price > 0),
    currency VARCHAR(3) NOT NULL DEFAULT 'USD' CHECK (currency IN ('UZS', 'USD')),
    is_negotiable BOOLEAN NOT NULL DEFAULT TRUE,
    utilities_included BOOLEAN NOT NULL DEFAULT FALSE,
    posted_by VARCHAR(20) NOT NULL DEFAULT 'owner' CHECK (posted_by IN ('owner', 'agent')),

    -- B. Qulayliklar (JSONB massiv)
    amenities JSONB NOT NULL DEFAULT '[]'::jsonb,

    -- D. Manzil va Lokatsiya
    region VARCHAR(80) NOT NULL,
    district VARCHAR(80) NOT NULL,
    mahalla_street VARCHAR(180) NOT NULL,
    landmark VARCHAR(180) DEFAULT '',
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,

    -- E. Holat, Moderatsiya va VIP/Top
    availability_status VARCHAR(20) NOT NULL DEFAULT 'available' CHECK (availability_status IN ('available', 'viewing', 'booked')),
    moderation_status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (moderation_status IN ('pending', 'approved', 'rejected')),
    rejection_reason TEXT DEFAULT '',
    is_vip BOOLEAN NOT NULL DEFAULT FALSE,
    vip_until TIMESTAMPTZ DEFAULT NULL,
    views_count INTEGER NOT NULL DEFAULT 0,
    has_video BOOLEAN NOT NULL DEFAULT FALSE,
    has_3d_tour BOOLEAN NOT NULL DEFAULT FALSE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_listings_owner ON listings (owner_id);
CREATE INDEX IF NOT EXISTS idx_listings_moderation_vip ON listings (moderation_status, is_vip DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_listings_search ON listings (deal_type, property_type, region, district, rooms, currency, price);
CREATE INDEX IF NOT EXISTS idx_listings_geo ON listings (latitude, longitude);
CREATE INDEX IF NOT EXISTS idx_listings_amenities ON listings USING GIN (amenities);

CREATE TABLE IF NOT EXISTS listing_media (
    id SERIAL PRIMARY KEY,
    listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    media_type VARCHAR(10) NOT NULL CHECK (media_type IN ('image', 'video')),
    url TEXT NOT NULL,
    public_id TEXT DEFAULT '',
    storage_provider VARCHAR(20) NOT NULL DEFAULT 'local',
    duration_seconds INTEGER DEFAULT 0,
    file_size_bytes BIGINT DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_listing_media_listing ON listing_media (listing_id, media_type, sort_order);

CREATE TABLE IF NOT EXISTS favorites (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, listing_id)
);

CREATE INDEX IF NOT EXISTS idx_favorites_user ON favorites (user_id);

CREATE TABLE IF NOT EXISTS reports (
    id SERIAL PRIMARY KEY,
    listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reason VARCHAR(80) NOT NULL,
    details TEXT DEFAULT '',
    status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reports_status ON reports (status, created_at DESC);

CREATE TABLE IF NOT EXISTS app_settings (
    key VARCHAR(80) PRIMARY KEY,
    value TEXT NOT NULL DEFAULT ''
);

-- 4K Ultra-HD 3D Virtual Tour & Interaktiv Maket jadvali
CREATE TABLE IF NOT EXISTS virtual_tours_3d (
    id SERIAL PRIMARY KEY,
    listing_id INTEGER UNIQUE NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'ready', 'failed')),
    progress INTEGER NOT NULL DEFAULT 0,
    quality_profile VARCHAR(20) NOT NULL DEFAULT '4K_ULTRA',
    source_video_url TEXT DEFAULT '',
    rooms_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    error_message TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tours3d_status ON virtual_tours_3d (status);
