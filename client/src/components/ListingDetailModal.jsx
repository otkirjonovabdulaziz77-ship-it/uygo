import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  X, ChevronLeft, ChevronRight, Phone, Send, Heart, Flag, MapPin,
  ShieldCheck, Maximize2, Layers, BedDouble, Video, CheckCircle2, Box
} from 'lucide-react';
import { AVAILABILITY_LABELS, DEAL_TYPES, PROPERTY_TYPES, formatPrice } from '../data/uzbekistan';
import { MapComponent } from './MapComponent';
import { Tour3DPlayer } from './Tour3DPlayer';

export const ListingDetailModal = ({ listingId, onClose, onOpenAuth }) => {
  const { user, token } = useAuth();
  const [listing, setListing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeIdx, setActiveIdx] = useState(0);
  const [showVideo, setShowVideo] = useState(false);
  const [show3DTour, setShow3DTour] = useState(false);
  const [revealedPhone, setRevealedPhone] = useState(null);
  const [ownerTelegram, setOwnerTelegram] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Soxta narx yoki rasm');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!listingId) return;
    setLoading(true);
    setRevealedPhone(null);
    setActiveIdx(0);
    setShowVideo(false);
    fetch(`/api/listings/${listingId}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((r) => r.json())
      .then((data) => setListing(data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [listingId, token]);

  if (!listingId) return null;

  const handleRevealPhone = async () => {
    try {
      const res = await fetch(`/api/listings/${listingId}/reveal-phone`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setRevealedPhone(data.phone);
      setOwnerTelegram(data.telegram_username || '');
    } catch (err) {
      setMsg(err.message);
    }
  };

  const handleFavorite = async () => {
    if (!user) return onOpenAuth?.();
    const res = await fetch(`/api/listings/${listingId}/favorite`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    setListing((prev) => (prev ? { ...prev, is_favorited: data.favorited } : prev));
  };

  const handleReport = async (e) => {
    e.preventDefault();
    if (!user) return onOpenAuth?.();
    const res = await fetch(`/api/listings/${listingId}/report`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ reason: reportReason }),
    });
    if (res.ok) {
      setReportOpen(false);
      setMsg('Shikoyatingiz administratorga yuborildi.');
    }
  };

  const images = listing?.images || [];
  const dealLabel = DEAL_TYPES.find((d) => d.id === listing?.deal_type)?.label || '';
  const propLabel = PROPERTY_TYPES.find((p) => p.id === listing?.property_type)?.label || '';
  const avail = AVAILABILITY_LABELS[listing?.availability_status] || AVAILABILITY_LABELS.available;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-5xl w-full shadow-2xl border border-slate-200 my-4 overflow-hidden max-h-[92vh] flex flex-col">
        {/* Top bar */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-white sticky top-0 z-20">
          <div className="flex items-center gap-2">
            <span className={`px-2.5 py-1 rounded-full text-xs font-extrabold border ${avail.color}`}>
              {avail.label}
            </span>
            <span className="text-xs font-bold text-slate-500">{dealLabel} • {propLabel}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleFavorite}
              className="p-2 rounded-xl border border-slate-200 hover:bg-rose-50 cursor-pointer"
              title="Saqlash"
            >
              <Heart className={`w-5 h-5 ${listing?.is_favorited ? 'fill-rose-500 text-rose-500' : 'text-slate-600'}`} />
            </button>
            <button
              onClick={() => setReportOpen((v) => !v)}
              className="p-2 rounded-xl border border-slate-200 hover:bg-amber-50 text-slate-600 cursor-pointer"
              title="Shikoyat qilish"
            >
              <Flag className="w-5 h-5" />
            </button>
            <button onClick={onClose} className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {loading || !listing ? (
          <div className="p-16 text-center text-sm font-bold text-slate-500">Yuklanmoqda...</div>
        ) : (
          <div className="overflow-y-auto p-5 sm:p-7 space-y-6">
            {msg && (
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-xs font-bold">
                {msg}
              </div>
            )}

            {reportOpen && (
              <form onSubmit={handleReport} className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row gap-3 items-center">
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl border border-amber-300 text-xs font-bold bg-white"
                >
                  <option>Soxta narx yoki rasm</option>
                  <option>Uy allaqachon sotilgan / band</option>
                  <option>Makler o‘zini mulk egasi deb ko‘rsatgan</option>
                  <option>Firibgarlik shubhasi</option>
                </select>
                <button type="submit" className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-extrabold cursor-pointer">
                  Shikoyat yuborish
                </button>
              </form>
            )}

            {/* Galereya + Video-tur */}
            <div className="space-y-3">
              <div className="relative aspect-[16/9] max-h-[420px] w-full bg-slate-900 rounded-2xl overflow-hidden">
                {showVideo && listing.video ? (
                  <video src={listing.video.url} controls autoPlay className="w-full h-full object-contain" />
                ) : (
                  <img
                    src={images[activeIdx]?.url || ''}
                    alt={listing.title}
                    className="w-full h-full object-cover"
                  />
                )}

                {!showVideo && images.length > 1 && (
                  <>
                    <button
                      onClick={() => setActiveIdx((i) => (i - 1 + images.length) % images.length)}
                      className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 flex items-center justify-center shadow-md cursor-pointer"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      onClick={() => setActiveIdx((i) => (i + 1) % images.length)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 flex items-center justify-center shadow-md cursor-pointer"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}

                <div className="absolute bottom-3 right-3 flex items-center gap-2">
                  {listing.has_3d_tour ? (
                    <button
                      onClick={() => setShow3DTour(true)}
                      className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs font-black flex items-center gap-1.5 shadow-lg cursor-pointer"
                    >
                      <Box className="w-4 h-4" />
                      3D Ko‘rish (4K)
                    </button>
                  ) : listing.tour_3d_status === 'processing' ? (
                    <span className="px-3.5 py-2 rounded-xl bg-amber-500/95 text-slate-950 text-xs font-black">
                      3D Maket tayyorlanmoqda...
                    </span>
                  ) : null}

                  {listing.video && (
                    <button
                      onClick={() => setShowVideo((v) => !v)}
                      className="px-3.5 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-md cursor-pointer"
                    >
                      <Video className="w-4 h-4" />
                      {showVideo ? 'Rasmlarga qaytish' : `Video (${listing.video.duration_seconds || 0}s)`}
                    </button>
                  )}
                </div>
              </div>

              <div className="flex gap-2 overflow-x-auto pb-1">
                {images.map((img, i) => (
                  <button
                    key={img.id}
                    onClick={() => { setShowVideo(false); setActiveIdx(i); }}
                    className={`w-20 h-14 rounded-xl overflow-hidden shrink-0 border-2 cursor-pointer ${
                      !showVideo && activeIdx === i ? 'border-blue-600' : 'border-transparent opacity-70'
                    }`}
                  >
                    <img src={img.url} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            </div>

            {/* Asosiy ma'lumotlar + Aloqa bloki */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-5">
                <div>
                  <h1 className="text-2xl font-black text-slate-900">{listing.title}</h1>
                  <p className="text-sm text-slate-600 flex items-center gap-1.5 mt-1">
                    <MapPin className="w-4 h-4 text-blue-600 shrink-0" />
                    {listing.region}, {listing.district}, {listing.mahalla_street}
                    {listing.landmark ? ` (Mo‘ljal: ${listing.landmark})` : ''}
                  </p>
                </div>

                {/* Xususiyatlar jadvali */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                    <p className="text-[11px] font-bold text-slate-500">Xonalar</p>
                    <p className="text-base font-black text-slate-900 flex items-center gap-1.5 mt-0.5">
                      <BedDouble className="w-4 h-4 text-blue-600" /> {listing.rooms} xona
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                    <p className="text-[11px] font-bold text-slate-500">Umumiy maydon</p>
                    <p className="text-base font-black text-slate-900 flex items-center gap-1.5 mt-0.5">
                      <Maximize2 className="w-4 h-4 text-blue-600" /> {listing.area_sqm} m²
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                    <p className="text-[11px] font-bold text-slate-500">Qavati</p>
                    <p className="text-base font-black text-slate-900 flex items-center gap-1.5 mt-0.5">
                      <Layers className="w-4 h-4 text-blue-600" /> {listing.floor_number}/{listing.total_floors}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                    <p className="text-[11px] font-bold text-slate-500">Kommunal</p>
                    <p className="text-xs font-black text-slate-900 mt-1">
                      {listing.utilities_included ? 'Ichida' : 'Alohida'}
                    </p>
                  </div>
                </div>

                {/* Tavsif */}
                {listing.description && (
                  <div>
                    <h3 className="text-sm font-black text-slate-900 mb-1.5">Tavsif</h3>
                    <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                      {listing.description}
                    </p>
                  </div>
                )}

                {/* Qulayliklar */}
                {listing.amenities?.length > 0 && (
                  <div>
                    <h3 className="text-sm font-black text-slate-900 mb-2">Qulayliklar</h3>
                    <div className="flex flex-wrap gap-2">
                      {listing.amenities.map((a) => (
                        <span
                          key={a}
                          className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> {a}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Xarita */}
                <div>
                  <h3 className="text-sm font-black text-slate-900 mb-2">Xaritadagi joylashuvi</h3>
                  <MapComponent
                    mode="detail"
                    center={[listing.latitude, listing.longitude]}
                    selectedCoords={[listing.latitude, listing.longitude]}
                    zoom={15}
                    heightClass="h-64"
                  />
                </div>
              </div>

              {/* O'ng ustun: Narx va Aloqa */}
              <div className="space-y-4">
                <div className="p-5 rounded-3xl border border-slate-200 bg-slate-50 space-y-4 sticky top-4">
                  <div>
                    <p className="text-3xl font-black text-slate-900">
                      {formatPrice(listing.price, listing.currency)}
                    </p>
                    <p className="text-xs font-bold text-slate-500 mt-0.5">
                      {listing.is_negotiable ? 'Narx kelishiladi' : 'Qat’iy narx'}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-white border border-slate-200 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-extrabold text-slate-900">{listing.owner_name}</p>
                      <p className="text-[11px] font-bold text-slate-500">
                        {listing.posted_by === 'owner' ? 'Mulk egasi' : 'Agent / Makler'}
                      </p>
                    </div>
                    {listing.owner_verified && (
                      <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 text-[11px] font-extrabold flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" /> Verified
                      </span>
                    )}
                  </div>

                  {revealedPhone ? (
                    <a
                      href={`tel:${revealedPhone}`}
                      className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm flex items-center justify-center gap-2 shadow-sm"
                    >
                      <Phone className="w-4 h-4" />
                      {revealedPhone}
                    </a>
                  ) : (
                    <button
                      onClick={handleRevealPhone}
                      className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                    >
                      <Phone className="w-4 h-4" />
                      Telefon raqamni ko‘rish
                    </button>
                  )}

                  {ownerTelegram && (
                    <a
                      href={`https://t.me/${ownerTelegram}`}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full py-3 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-extrabold text-xs flex items-center justify-center gap-2"
                    >
                      <Send className="w-4 h-4" />
                      Telegramdan yozish (@{ownerTelegram})
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {show3DTour && (
        <Tour3DPlayer
          listingId={listingId}
          listingTitle={listing?.title}
          ownerPhone={revealedPhone || ''}
          ownerTelegram={ownerTelegram || listing?.owner_telegram || ''}
          onClose={() => setShow3DTour(false)}
        />
      )}
    </div>
  );
};
