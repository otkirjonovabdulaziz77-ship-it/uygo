import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { REGIONS_DATA, REGION_COORDS, PROPERTY_TYPES } from '../data/uzbekistan';
import { ListingCard } from './ListingCard';
import { MapComponent } from './MapComponent';
import { Search, Map as MapIcon, LayoutGrid, SlidersHorizontal, RotateCcw } from 'lucide-react';

export const SearchHome = ({ onOpenDetail, onOpenAuth }) => {
  const { user, token } = useAuth();
  const [listings, setListings] = useState([]);
  const [favoriteIds, setFavoriteIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'map'
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Filters
  const [dealType, setDealType] = useState('all'); // 'all' | 'rent' | 'sale'
  const [propertyType, setPropertyType] = useState('all');
  const [region, setRegion] = useState('Barchasi');
  const [district, setDistrict] = useState('Barchasi');
  const [rooms, setRooms] = useState('all');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [currency, setCurrency] = useState('');
  const [postedBy, setPostedBy] = useState('');
  const [hasVideo, setHasVideo] = useState(false);
  const [onlyWifiFurniture, setOnlyWifiFurniture] = useState(false);
  const [search, setSearch] = useState('');

  const districts = useMemo(
    () => (region !== 'Barchasi' ? REGIONS_DATA[region] || [] : []),
    [region]
  );

  const fetchListings = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (dealType !== 'all') params.set('deal_type', dealType);
      if (propertyType !== 'all') params.set('property_type', propertyType);
      if (region !== 'Barchasi') params.set('region', region);
      if (district !== 'Barchasi') params.set('district', district);
      if (rooms !== 'all') params.set('rooms', rooms);
      if (minPrice) params.set('min_price', minPrice);
      if (maxPrice) params.set('max_price', maxPrice);
      if (currency) params.set('currency', currency);
      if (postedBy) params.set('posted_by', postedBy);
      if (hasVideo) params.set('has_video', 'true');
      if (onlyWifiFurniture) params.set('amenity', 'Wi-Fi,Mebel');
      if (search.trim()) params.set('search', search.trim());

      const res = await fetch(`/api/listings?${params.toString()}`);
      const data = await res.json();
      setListings(Array.isArray(data) ? data : []);
    } catch {
      setListings([]);
    } finally {
      setLoading(false);
    }
  }, [dealType, propertyType, region, district, rooms, minPrice, maxPrice, currency, postedBy, hasVideo, onlyWifiFurniture, search]);

  useEffect(() => {
    fetchListings();
  }, [fetchListings]);

  useEffect(() => {
    if (!token) {
      setFavoriteIds(new Set());
      return;
    }
    fetch('/api/listings/user/favorites', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) setFavoriteIds(new Set(data.map((i) => i.id)));
      })
      .catch(() => {});
  }, [token]);

  const handleToggleFavorite = async (id) => {
    if (!user) return onOpenAuth?.();
    const res = await fetch(`/api/listings/${id}/favorite`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    setFavoriteIds((prev) => {
      const next = new Set(prev);
      if (data.favorited) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const resetFilters = () => {
    setDealType('all');
    setPropertyType('all');
    setRegion('Barchasi');
    setDistrict('Barchasi');
    setRooms('all');
    setMinPrice('');
    setMaxPrice('');
    setCurrency('');
    setPostedBy('');
    setHasVideo(false);
    setOnlyWifiFurniture(false);
    setSearch('');
  };

  const mapCenter = region !== 'Barchasi' && REGION_COORDS[region]
    ? REGION_COORDS[region]
    : [41.2995, 69.2401];

  return (
    <div className="space-y-6">
      {/* Hero + Aqlli Qidiruv Paneli */}
      <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900">
              O‘zbekistondagi ishonchli uy-joylar
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Kamida 7 ta haqiqiy rasm va video-turlar bilan tekshirilgan e’lonlar
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setViewMode('grid')}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 border cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200'
              }`}
            >
              <LayoutGrid className="w-4 h-4" /> Ro‘yxat
            </button>
            <button
              onClick={() => setViewMode('map')}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 border cursor-pointer ${
                viewMode === 'map'
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-slate-700 border-slate-200'
              }`}
            >
              <MapIcon className="w-4 h-4" /> Xaritadan qidirish
            </button>
          </div>
        </div>

        {/* Asosiy filtrlar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {/* Bitim turi */}
          <div className="grid grid-cols-3 bg-slate-100 p-1 rounded-xl text-xs font-bold">
            {[
              { id: 'all', label: 'Barchasi' },
              { id: 'rent', label: 'Ijara' },
              { id: 'sale', label: 'Sotib olish' },
            ].map((b) => (
              <button
                key={b.id}
                onClick={() => setDealType(b.id)}
                className={`py-2 rounded-lg transition cursor-pointer ${
                  dealType === b.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>

          {/* Mulk turi */}
          <select
            value={propertyType}
            onChange={(e) => setPropertyType(e.target.value)}
            className="px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-bold bg-white"
          >
            <option value="all">Barcha mulk turlari</option>
            {PROPERTY_TYPES.map((p) => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
          </select>

          {/* Viloyat */}
          <select
            value={region}
            onChange={(e) => { setRegion(e.target.value); setDistrict('Barchasi'); }}
            className="px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-bold bg-white"
          >
            <option value="Barchasi">Barcha viloyatlar</option>
            {Object.keys(REGIONS_DATA).map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>

          {/* Tuman */}
          <select
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            disabled={region === 'Barchasi'}
            className="px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-bold bg-white disabled:opacity-50"
          >
            <option value="Barchasi">Barcha tumanlar</option>
            {districts.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>

          {/* Qidiruv matni */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ko‘cha, metro, mo‘ljal..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Qo'shimcha filtrlar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowAdvanced((v) => !v)}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Narx va qo‘shimcha filtrlar
            </button>

            <button
              onClick={() => setPostedBy((v) => (v === 'owner' ? '' : 'owner'))}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                postedBy === 'owner'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              Faqat mulk egasidan
            </button>

            <button
              onClick={() => setHasVideo((v) => !v)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                hasVideo
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              Videoli e’lonlar
            </button>

            <button
              onClick={() => setOnlyWifiFurniture((v) => !v)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                onlyWifiFurniture
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              Wi-Fi + Mebel bor
            </button>
          </div>

          <button
            onClick={resetFilters}
            className="text-xs font-bold text-slate-500 hover:text-slate-800 flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Tozalash
          </button>
        </div>

        {showAdvanced && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
            <select
              value={rooms}
              onChange={(e) => setRooms(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
            >
              <option value="all">Xonalar: Barchasi</option>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>{n === 5 ? '5+' : n} xona</option>
              ))}
            </select>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
            >
              <option value="">Valyuta: Barchasi</option>
              <option value="USD">USD ($)</option>
              <option value="UZS">UZS (so‘m)</option>
            </select>
            <input
              type="number"
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              placeholder="Min narx"
              className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
            />
            <input
              type="number"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              placeholder="Max narx"
              className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
            />
          </div>
        )}
      </div>

      {/* Natijalar: Xarita yoki Kartochkalar */}
      {loading ? (
        <div className="py-16 text-center text-sm font-bold text-slate-500">E’lonlar yuklanmoqda...</div>
      ) : viewMode === 'map' ? (
        <MapComponent
          mode="search"
          center={mapCenter}
          zoom={region === 'Barchasi' ? 11 : 13}
          listings={listings}
          onSelectListing={(item) => onOpenDetail(item)}
          heightClass="h-[540px]"
        />
      ) : listings.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-2">
          <p className="text-base font-extrabold text-slate-700">So‘rovingiz bo‘yicha e’lon topilmadi</p>
          <p className="text-xs text-slate-500">Filtrlarni yumshatib qayta qidirib ko‘ring.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {listings.map((item) => (
            <ListingCard
              key={item.id}
              listing={item}
              onOpenDetail={onOpenDetail}
              onToggleFavorite={handleToggleFavorite}
              isFavorited={favoriteIds.has(item.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
};
