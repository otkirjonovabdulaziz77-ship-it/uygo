const { Bot } = require('grammy');
const { get, run } = require('../db');

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const BOT_USERNAME = process.env.TELEGRAM_BOT_USERNAME || '';

let bot = null;

function isTelegramConfigured() {
  return Boolean(BOT_TOKEN && BOT_USERNAME);
}

async function sendTelegramMessage(chatId, htmlText) {
  if (!bot || !chatId) return false;
  try {
    await bot.api.sendMessage(chatId, htmlText, { parse_mode: 'HTML' });
    return true;
  } catch (err) {
    console.error('[TG] Xabar yuborishda xatolik:', err.message);
    return false;
  }
}

function startTelegramBot() {
  if (!isTelegramConfigured()) {
    console.log('ℹ️  Telegram OTP o‘chirilgan (.env da TELEGRAM_BOT_TOKEN va TELEGRAM_BOT_USERNAME yo‘q). Dev rejimida OTP server konsolida ko‘rinadi.');
    return;
  }

  bot = new Bot(BOT_TOKEN);

  bot.command('start', async (ctx) => {
    const payload = (ctx.match || '').trim();
    const chatId = String(ctx.chat.id);
    const username = ctx.from?.username || '';

    // Deep link: /start otp_998901234567
    const match = payload.match(/^otp_(\d{9,15})$/);
    if (match) {
      const cleanPhone = `+${match[1]}`;
      await run(
        'UPDATE users SET telegram_chat_id = ?, telegram_username = ? WHERE phone = ?',
        [chatId, username, cleanPhone]
      ).catch(() => {});

      const otp = await get(
        'SELECT * FROM otp_codes WHERE phone = ? AND is_used = ? AND expires_at > ? ORDER BY id DESC LIMIT 1',
        [cleanPhone, false, Date.now()]
      ).catch(async () => {
        // SQLite boolean fallback (0)
        return get(
          'SELECT * FROM otp_codes WHERE phone = ? AND is_used = 0 AND expires_at > ? ORDER BY id DESC LIMIT 1',
          [cleanPhone, Date.now()]
        );
      });

      if (otp && otp.plain_hint) {
        // Agar plain_hint xotirada bo'lmasa ham, foydalanuvchiga xabar beramiz
      }

      // Eslatma: Xavfsizlik uchun bazada faqat code_hash saqlanadi;
      // Agar foydalanuvchi /start bosgan bo'lsa, yangi bog'langan chat_id ni saqladik va
      // agar server xotirasida vaqtinchalik OTP bo'lsa darhol yuboramiz.
      const pendingCode = pendingPlainOtps.get(cleanPhone);
      if (pendingCode && pendingCode.expiresAt > Date.now()) {
        await ctx.reply(
          `🏠 <b>UyGo</b> tasdiqlash kodingiz:\n\n🔐 <code>${pendingCode.code}</code>\n\n⏳ Kod <b>3 daqiqa</b> amal qiladi. Hech kimga bermang!`,
          { parse_mode: 'HTML' }
        );
      } else {
        await ctx.reply(
          `✅ Telegram hisobingiz <b>${cleanPhone}</b> raqamiga bog‘landi!\n\nEndi saytga qaytib <b>"Kod yuborish"</b> tugmasini bosing — kod darhol shu yerga keladi.`,
          { parse_mode: 'HTML' }
        );
      }
      return;
    }

    await ctx.reply(
      `🏠 <b>UyGo</b> — O‘zbekiston zamonaviy uy-joy platformasining rasmiy Telegram botiga xush kelibsiz!\n\nSaytga kirish uchun saytdagi <b>"Telegram orqali kod olish"</b> tugmasini bosing.`,
      { parse_mode: 'HTML' }
    );
  });

  bot.catch((err) => {
    console.error('[TG BOT ERROR]', err.message);
  });

  bot.start({
    onStart: () => console.log(`🤖 Telegram OTP Bot (grammy) faol: @${BOT_USERNAME}`),
  });
}

// 3 daqiqalik vaqtinchalik xotira (faqat /start deep-link orqali birinchi marta ulanayotganda yuborish uchun)
const pendingPlainOtps = new Map();

function rememberPlainOtp(phone, code, expiresAt) {
  pendingPlainOtps.set(phone, { code, expiresAt });
  setTimeout(() => {
    const item = pendingPlainOtps.get(phone);
    if (item && item.expiresAt <= Date.now()) {
      pendingPlainOtps.delete(phone);
    }
  }, 3 * 60 * 1000 + 5000);
}

async function notifyListingModeration(user, listing, status, reason = '') {
  if (!user?.telegram_chat_id) return false;
  if (status === 'approved') {
    return sendTelegramMessage(
      user.telegram_chat_id,
      `✅ <b>E’loningiz tasdiqlandi!</b>\n\n🏠 <b>${listing.title}</b>\n📍 ${listing.region}, ${listing.district}\n\nEndi e’loningiz barcha foydalanuvchilarga ko‘rinmoqda.`
    );
  }
  return sendTelegramMessage(
    user.telegram_chat_id,
    `❌ <b>E’loningiz rad etildi</b>\n\n🏠 <b>${listing.title}</b>\n📝 Sabab: <i>${reason || 'Qoidalarga mos kelmadi'}</i>\n\nTahrirlab qayta yuborishingiz mumkin.`
  );
}

async function broadcastToUsers(chatIds, message) {
  let sent = 0;
  let failed = 0;
  for (const chatId of chatIds) {
    if (!chatId) continue;
    const ok = await sendTelegramMessage(chatId, `📢 <b>UyGo Yangiligi</b>\n\n${message}`);
    if (ok) sent++;
    else failed++;
    // Telegram rate limitdan qochish uchun kichik pauza
    await new Promise((r) => setTimeout(r, 40));
  }
  return { sent, failed };
}

module.exports = {
  isTelegramConfigured,
  BOT_USERNAME,
  startTelegramBot,
  sendTelegramMessage,
  rememberPlainOtp,
  notifyListingModeration,
  broadcastToUsers,
};
