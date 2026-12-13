import React from 'react';
import { Heart, MapPin, Video, ShieldCheck, Crown, Maximize2, Layers, BedDouble } from 'lucide-react';
import { AVAILABILITY_LABELS, DEAL_TYPES, PROPERTY_TYPES, formatPrice } from '../data/uzbekistan';

export const ListingCard = ({ listing, onOpenDetail, onToggleFavorite, isFavorited }) => {
  const dealLabel = DEAL_TYPES.find((d) => d.id === listing.deal_type)?.label || listing.deal_type;
  const propLabel = PROPERTY_TYPES.find((p) => p.id === listing.property_type)?.label || listing.property_type;
  const avail = AVAILABILITY_LABELS[listing.availability_status] || AVAILABILITY_LABELS.available;
  const isBooked = listing.availability_status === 'booked';
  const coverImg = listing.images?.[0]?.url || 'https://placehold.co/600x400/e2e8f0/475569?text=UyGo';

  return (
    <div
      onClick={() => onOpenDetail(listing)}
      className={`group bg-white rounded-2xl border overflow-hidden shadow-xs hover:shadow-xl transition-all duration-200 cursor-pointer flex flex-col justify-between ${
        listing.is_vip ? 'border-amber-400 ring-1 ring-amber-300/60' : 'border-slate-200'
      } ${isBooked ? 'opacity-70 grayscale-[35%]' : ''}`}
    >
      <div>
        {/* Image Header (Airbnb/Zillow style) */}
        <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
          <img
            src={coverImg}
            alt={listing.title}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />

          {/* Top Left Badges */}
          <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
            {listing.is_vip && (
              <span className="px-2.5 py-1 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-sm">
                <Crown className="w-3 h-3" /> TOP
              </span>
            )}
            <span className="px-2.5 py-1 rounded-full bg-slate-900/80 backdrop-blur-xs text-white text-[10px] font-bold">
              {dealLabel}
            </span>
            {listing.has_video && (
              <span className="px-2 py-1 rounded-full bg-blue-600/90 text-white text-[10px] font-bold flex items-center gap-1">
                <Video className="w-3 h-3" /> Video
              </span>
            )}
            {listing.tour_3d_status === 'processing' && (
              <span className="px-2 py-1 rounded-full bg-amber-500/95 text-slate-950 text-[10px] font-black animate-pulse">
                3D tayyorlanmoqda...
              </span>
            )}
            {listing.has_3d_tour && listing.tour_3d_status !== 'processing' && (
              <span className="px-2 py-1 rounded-full bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-[10px] font-black shadow-sm">
                3D (4K)
              </span>
            )}
          </div>

          {/* Favorite Heart */}
          {onToggleFavorite && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(listing.id);
              }}
              className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 hover:bg-white flex items-center justify-center shadow-sm transition cursor-pointer"
            >
              <Heart
                className={`w-4 h-4 ${isFavorited ? 'fill-rose-500 text-rose-500' : 'text-slate-700'}`}
              />
            </button>
          )}

          {/* Bottom Image Count + Availability */}
          <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between">
            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${avail.color}`}>
              {avail.label}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-black/60 text-white text-[10px] font-bold">
              {listing.images?.length || 0} rasm
            </span>
          </div>
        </div>

        {/* Card Body */}
        <div className="p-4 space-y-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-lg font-black text-slate-900">
              {formatPrice(listing.price, listing.currency)}
              {listing.deal_type === 'rent_monthly' && (
                <span className="text-xs font-semibold text-slate-500"> /oy</span>
              )}
              {listing.deal_type === 'rent_daily' && (
                <span className="text-xs font-semibold text-slate-500"> /kun</span>
              )}
            </p>
            <span
              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md ${
                listing.posted_by === 'owner'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {listing.posted_by === 'owner' ? 'Mulk egasi' : 'Rieltor'}
            </span>
          </div>

          <h3 className="font-bold text-sm text-slate-800 line-clamp-1 group-hover:text-blue-600 transition">
            {listing.title}
          </h3>

          <div className="flex items-center gap-3 text-xs font-semibold text-slate-600">
            <span className="flex items-center gap-1">
              <BedDouble className="w-3.5 h-3.5 text-slate-400" />
              {listing.rooms} xona
            </span>
            <span className="flex items-center gap-1">
              <Maximize2 className="w-3.5 h-3.5 text-slate-400" />
              {listing.area_sqm} m²
            </span>
            <span className="flex items-center gap-1">
              <Layers className="w-3.5 h-3.5 text-slate-400" />
              {listing.floor_number}/{listing.total_floors}
            </span>
          </div>

          <p className="text-xs text-slate-500 flex items-center gap-1 line-clamp-1">
            <MapPin className="w-3.5 h-3.5 text-blue-500 shrink-0" />
            {listing.region}, {listing.district} — {listing.mahalla_street}
          </p>
        </div>
      </div>

      {/* Footer */}
      <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[11px] font-semibold text-slate-500">
        <span>{propLabel}</span>
        {listing.owner_verified && (
          <span className="flex items-center gap-1 text-blue-600 font-bold">
            <ShieldCheck className="w-3.5 h-3.5" /> Ishonchli
          </span>
        )}
      </div>
    </div>
  );
};
