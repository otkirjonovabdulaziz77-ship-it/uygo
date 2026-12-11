# UyGo — Serverga Joylash (Deploy) Yo‘riqnomasi

Ushbu qo‘llanma **UyGo** ko‘chmas mulk platformasini **Render**, **Supabase/Neon PostgreSQL**, **Cloudinary** va **VPS (Ubuntu + Nginx + PM2)** ga joylash tartibini tushuntiradi.

---

## 1. Tashqi Xizmatlarni Sozlash

### A. PostgreSQL Ma’lumotlar Bazasi (Supabase, Neon yoki Render PostgreSQL)
1. Yangi PostgreSQL bazasini yarating va `DATABASE_URL` ni oling:
   `postgresql://user:password@host:5432/uygo_db`
2. Server birinchi marta ishga tushganda `server/schema.sql` avtomatik ravishda barcha jadvallarni (`users`, `otp_codes`, `listings`, `listing_media`, `favorites`, `reports`, `app_settings`) va indekslarni yaratadi.

### B. Cloudinary Media Storage (Rasm va Video CDN)
1. [Cloudinary](https://cloudinary.com/) da bepul/pro akkaunt oching.
2. Dashboard dan quyidagi 3 ta qiymatni oling:
   - `CLOUDINARY_CLOUD_NAME`
   - `CLOUDINARY_API_KEY`
   - `CLOUDINARY_API_SECRET`
3. *Izoh:* Barcha rasmlar backendda `sharp` orqali **WebP** formatga siqilib yuklanadi; e’lon o‘chirilganda Cloudinary dan ham avtomatik o‘chiriladi.

### C. Telegram OTP Bot (`@BotFather`)
1. Telegramda `@BotFather` ga `/newbot` yozing.
2. Bot tokeni (`TELEGRAM_BOT_TOKEN`) va username (`TELEGRAM_BOT_USERNAME`, `@` belgisiz) ni oling.

---

## 2. `.env` Fayl Namuna Sozlamalari

```env
PORT=5001
NODE_ENV=production
CLIENT_URL=https://uygo.uz

DATABASE_URL=postgresql://user:pass@host:5432/uygo_db

JWT_SECRET=uzun_tasodifiy_maxfiy_kalit_kamida_32_belgi
JWT_REFRESH_SECRET=boshqa_uzun_tasodifiy_maxfiy_kalit_32_belgi
JWT_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=30d

ADMIN_PHONE=+998900000000
ADMIN_SECRET=Sizning_Kuchli_Admin_Parolingiz_2026

TELEGRAM_BOT_TOKEN=123456:ABC-DEF...
TELEGRAM_BOT_USERNAME=uygo_auth_bot

CLOUDINARY_CLOUD_NAME=your_cloud
CLOUDINARY_API_KEY=your_key
CLOUDINARY_API_SECRET=your_secret
```

---

## 3. Render.com ga Joylash (1-usul — Eng oson)
1. Loyihani GitHub ga yuklang.
2. Render da **New Web Service** yarating.
3. **Build Command:** `npm run render-build`
4. **Start Command:** `npm start`
5. **Environment Variables** bo‘limiga yuqoridagi `.env` qiymatlarini kiriting.

---

## 4. VPS Serverga Joylash (2-usul — Ubuntu + PM2 + Nginx)
```bash
# 1. Node.js 20+ o'rnatish va loyihani klonlash
git clone <repo-url> uygo && cd uygo
npm run render-build

# 2. PM2 orqali ishga tushirish
npm install -g pm2
pm2 start server/index.js --name uygo-api
pm2 save && pm2 startup
```

**Nginx konfiguratsiyasi (`/etc/nginx/sites-available/uygo`):**
```nginx
server {
    listen 80;
    server_name uygo.uz www.uygo.uz;
    client_max_body_size 120M; # 100MB video + 20 ta rasm uchun

    location / {
        proxy_pass http://127.0.0.1:5001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```
So‘ngra SSL sertifikat oling: `sudo certbot --nginx -d uygo.uz -d www.uygo.uz`.
