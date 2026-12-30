import React, { useState, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  REGIONS_DATA, REGION_COORDS, DEAL_TYPES, PROPERTY_TYPES, AMENITIES_LIST,
} from '../data/uzbekistan';
import { MapComponent } from './MapComponent';
import { X, UploadCloud, Video, AlertTriangle, CheckCircle2, Trash2, MapPin } from 'lucide-react';

export const AddListingModal = ({ open, onClose, onCreated }) => {
  const { token } = useAuth();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dealType, setDealType] = useState('rent_monthly');
  const [propertyType, setPropertyType] = useState('apartment');
  const [rooms, setRooms] = useState(2);
  const [areaSqm, setAreaSqm] = useState('');
  const [floorNumber, setFloorNumber] = useState('3');
  const [totalFloors, setTotalFloors] = useState('9');
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [isNegotiable, setIsNegotiable] = useState(true);
  const [utilitiesIncluded, setUtilitiesIncluded] = useState(false);
  const [postedBy, setPostedBy] = useState('owner');
  const [amenities, setAmenities] = useState([]);

  const [region, setRegion] = useState('Toshkent shahri');
  const [district, setDistrict] = useState('Yunusobod');
  const [mahallaStreet, setMahallaStreet] = useState('');
  const [landmark, setLandmark] = useState('');
  const [coords, setCoords] = useState(REGION_COORDS['Toshkent shahri']);

  const [images, setImages] = useState([]); // { file, preview }
  const [videoFile, setVideoFile] = useState(null);
  const [videoUrl, setVideoUrl] = useState('');
  const [videoPreview, setVideoPreview] = useState('');
  const [videoDuration, setVideoDuration] = useState(0);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStage, setUploadStage] = useState('');
  const videoXhrRef = React.useRef(null);

  // Fast browser-side image compression (5 MB phone photo -> ~140 KB JPEG!)
  const compressImageFast = (file) =>
    new Promise((resolve) => {
      if (!file || !file.type.startsWith('image/') || file.size < 250 * 1024) {
        return resolve(file);
      }
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        try {
          const maxDim = 1280;
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) { h = Math.round((h * maxDim) / w); w = maxDim; }
            else { w = Math.round((w * maxDim) / h); h = maxDim; }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          canvas.toBlob(
            (blob) => {
              if (!blob) return resolve(file);
              resolve(new File([blob], (file.name || 'photo').replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' }));
            },
            'image/jpeg',
            0.8
          );
        } catch {
          resolve(file);
        }
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
      img.src = url;
    });

  const districts = useMemo(() => REGIONS_DATA[region] || [], [region]);

  if (!open) return null;

  const handleRegionChange = (newRegion) => {
    setRegion(newRegion);
    const list = REGIONS_DATA[newRegion] || [];
    setDistrict(list[0] || '');
    if (REGION_COORDS[newRegion]) {
      setCoords(REGION_COORDS[newRegion]);
    }
  };

  const toggleAmenity = (item) => {
    setAmenities((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item]
    );
  };

  const handleImagesSelect = (e) => {
    const files = Array.from(e.target.files || []);
    const valid = files.filter((f) => ['image/jpeg', 'image/png', 'image/webp'].includes(f.type));
    if (valid.length !== files.length) {
      setError('Faqat JPG, PNG yoki WEBP rasm formatlari ruxsat etiladi!');
    } else {
      setError('');
    }
    const mapped = valid.map((file) => ({
      file,
      preview: URL.createObjectURL(file),
    }));
    setImages((prev) => [...prev, ...mapped].slice(0, 20));
  };

  const removeImage = (idx) => {
    setImages((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleVideoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const okExt = ['mp4', 'mov', 'webm', 'm4v', '3gp', 'ogv'].includes(ext);
    const okMime = file.type.startsWith('video/') || file.type === 'application/octet-stream' || !file.type;
    if (!okExt && !okMime) {
      setError('Faqat MP4, MOV, WebM, M4V yoki 3GP video formatlari ruxsat etiladi!');
      return;
    }
    if (file.size > 100 * 1024 * 1024) {
      setError('Video hajmi 100 MB dan oshmasligi kerak!');
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setError('');
    setVideoFile(file);
    setVideoPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return previewUrl;
    });

    const tempVideo = document.createElement('video');
    tempVideo.preload = 'metadata';
    tempVideo.onloadedmetadata = () => {
      const dur = Math.round(tempVideo.duration || 0);
      if (dur > 180) {
        setError(`Video davomiyligi maksimal 3 daqiqa (180 soniya) bo‘lishi kerak! Sizning video: ${dur} soniya.`);
        setVideoFile(null);
        setVideoDuration(0);
        setVideoPreview('');
        URL.revokeObjectURL(previewUrl);
      } else {
        setVideoDuration(dur);
      }
    };
    tempVideo.onerror = () => {
      // Allow upload even if browser can't read metadata locally (server validates safely)
      setVideoDuration(0);
    };
    tempVideo.src = previewUrl;
  };

  const hasEnoughImages = images.length >= 7;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!hasEnoughImages) {
      setError('Kamida 7 ta rasm yuklash majburiy!');
      return;
    }
    setError('');
    setSubmitting(true);
    setUploadProgress(5);
    setUploadStage('1/2: Rasmlar va e’lon saqlanmoqda...');

    try {
      const fd = new FormData();
      fd.append('title', title);
      fd.append('description', description);
      fd.append('deal_type', dealType);
      fd.append('property_type', propertyType);
      fd.append('rooms', rooms);
      fd.append('area_sqm', areaSqm);
      fd.append('floor_number', floorNumber);
      fd.append('total_floors', totalFloors);
      fd.append('price', price);
      fd.append('currency', currency);
      fd.append('is_negotiable', String(isNegotiable));
      fd.append('utilities_included', String(utilitiesIncluded));
      fd.append('posted_by', postedBy);
      fd.append('amenities', JSON.stringify(amenities));
      fd.append('region', region);
      fd.append('district', district);
      fd.append('mahalla_street', mahallaStreet);
      fd.append('landmark', landmark);
      fd.append('latitude', coords[0]);
      fd.append('longitude', coords[1]);
      if (videoUrl.trim()) {
        fd.append('video_url', videoUrl.trim());
      }

      // 1-BOSQICH: Faqat e'lon + siqilgan rasmlarni tez (1–3 soniyada) saqlaymiz!
      const compressedImages = await Promise.all(images.map((img) => compressImageFast(img.file)));
      compressedImages.forEach((file) => fd.append('images', file));

      const created = await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/listings');
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        xhr.timeout = 60000;

        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable) {
            const pct = Math.min(92, Math.max(8, Math.round((ev.loaded / ev.total) * 92)));
            setUploadProgress(pct);
          }
        };

        xhr.onload = () => {
          let data = {};
          try { data = JSON.parse(xhr.responseText || '{}'); }
          catch { data = { error: `Server xatosi (HTTP ${xhr.status})` }; }
          if (xhr.status >= 200 && xhr.status < 300) resolve(data);
          else reject(new Error(data.error || `E’lon yuklashda xatolik (HTTP ${xhr.status})`));
        };

        xhr.onerror = () => reject(new Error('Internet yoki server bilan aloqa uzildi. Qayta urinib ko‘ring.'));
        xhr.ontimeout = () => reject(new Error('E’lon yuborish vaqti tugadi. Qayta urining.'));
        xhr.send(fd);
      });

      // 2-BOSQICH: Video fayl bo'lsa — e'lon ALLAQACHON saqlangan! Endi videoni alohida yuklaymiz
      if (videoFile && created?.id && !videoUrl.trim()) {
        setUploadStage('2/2: E’lon saqlandi ✅ Video yuklanmoqda...');
        setUploadProgress(3);
        try {
          await new Promise((resolve) => {
            const vfd = new FormData();
            vfd.append('video', videoFile);
            vfd.append('video_duration', String(videoDuration));

            const vxhr = new XMLHttpRequest();
            videoXhrRef.current = vxhr;
            vxhr.open('POST', `/api/listings/${created.id}/video`);
            vxhr.setRequestHeader('Authorization', `Bearer ${token}`);
            vxhr.timeout = 180000;

            vxhr.upload.onprogress = (ev) => {
              if (ev.lengthComputable) {
                const pct = Math.min(98, Math.max(5, Math.round((ev.loaded / ev.total) * 98)));
                setUploadProgress(pct);
              }
            };
            vxhr.onload = () => { videoXhrRef.current = null; resolve(true); };
            vxhr.onabort = () => { videoXhrRef.current = null; resolve(false); };
            vxhr.onerror = () => { videoXhrRef.current = null; resolve(false); };
            vxhr.ontimeout = () => { videoXhrRef.current = null; resolve(false); };
            vxhr.send(vfd);
          });
        } catch {}
      }

      setUploadProgress(100);
      onCreated?.();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      videoXhrRef.current = null;
      setSubmitting(false);
      setUploadProgress(0);
      setUploadStage('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-4xl w-full shadow-2xl border border-slate-200 my-6 overflow-hidden">
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between sticky top-0 z-10">
          <h2 className="font-black text-lg">Yangi e’lon joylash</h2>
          <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-slate-800 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-7 space-y-7 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          {/* A. Asosiy parametrlar */}
          <section className="space-y-4">
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-500">
              A. Asosiy parametrlar
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Sarlavha *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Masalan: Yunusobod 4-mavzeda 3 xonali yevro kvartira"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">E’lon turi *</label>
                  <select
                    value={dealType}
                    onChange={(e) => setDealType(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold"
                  >
                    {DEAL_TYPES.map((d) => (
                      <option key={d.id} value={d.id}>{d.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Mulk turi *</label>
                  <select
                    value={propertyType}
                    onChange={(e) => setPropertyType(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold"
                  >
                    {PROPERTY_TYPES.map((p) => (
                      <option key={p.id} value={p.id}>{p.label}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Xonalar soni *</label>
                <select
                  value={rooms}
                  onChange={(e) => setRooms(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-bold"
                >
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>{n === 5 ? '5+' : n} xona</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Maydoni (m²) *</label>
                <input
                  type="number"
                  required
                  min="1"
                  value={areaSqm}
                  onChange={(e) => setAreaSqm(e.target.value)}
                  placeholder="72"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Qavati</label>
                <input
                  type="number"
                  min="1"
                  value={floorNumber}
                  onChange={(e) => setFloorNumber(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Bino qavatliligi</label>
                <input
                  type="number"
                  min="1"
                  value={totalFloors}
                  onChange={(e) => setTotalFloors(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="flex gap-2">
                <div className="flex-1">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Narxi *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="600"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-bold"
                  />
                </div>
                <div className="w-24">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Valyuta</label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full px-2.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold"
                  >
                    <option value="USD">USD</option>
                    <option value="UZS">UZS</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Kim tomonidan *</label>
                <select
                  value={postedBy}
                  onChange={(e) => setPostedBy(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-bold"
                >
                  <option value="owner">Mulk egasi (Maklersiz)</option>
                  <option value="agent">Agent / Makler</option>
                </select>
              </div>

              <div className="flex flex-col justify-end gap-2 pb-1">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isNegotiable}
                    onChange={(e) => setIsNegotiable(e.target.checked)}
                    className="rounded text-blue-600"
                  />
                  Narx kelishiladi
                </label>
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={utilitiesIncluded}
                    onChange={(e) => setUtilitiesIncluded(e.target.checked)}
                    className="rounded text-blue-600"
                  />
                  Kommunal to‘lovlar ichida
                </label>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Batafsil tavsif</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Uy holati, ta'miri, yaqin atrofdagi maktab, metro, do'konlar haqida yozing..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </section>

          {/* B. Qulayliklar */}
          <section className="space-y-3">
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-500">
              B. Qulayliklar
            </h3>
            <div className="flex flex-wrap gap-2">
              {AMENITIES_LIST.map((item) => {
                const active = amenities.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleAmenity(item)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                      active
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </section>

          {/* C. Media yuklash (Kamida 7 ta rasm + 3 daqiqalik video) */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-500">
                C. Rasmlar va Video-tur (Qat’iy talab!)
              </h3>
              <span
                className={`text-xs font-extrabold px-2.5 py-1 rounded-full ${
                  hasEnoughImages ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
                }`}
              >
                {images.length} / 7+ rasm (max 20)
              </span>
            </div>

            {!hasEnoughImages && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Diqqat: Kamida 7 ta rasm yuklash majburiy! Yana {7 - images.length} ta rasm qo‘shing, aks holda e’lon chop etilmaydi.
              </div>
            )}

            <label className="block border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-2xl p-5 text-center cursor-pointer transition bg-slate-50">
              <UploadCloud className="w-8 h-8 text-blue-600 mx-auto mb-1.5" />
              <p className="text-xs font-extrabold text-slate-700">
                Rasmlarni tanlang (JPG, PNG, WEBP — avtomatik WebP siqiladi)
              </p>
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImagesSelect}
                className="hidden"
              />
            </label>

            {images.length > 0 && (
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2.5">
                {images.map((img, idx) => (
                  <div key={idx} className="relative aspect-square rounded-xl overflow-hidden border border-slate-200 group">
                    <img src={img.preview} alt="" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removeImage(idx)}
                      className="absolute top-1 right-1 p-1 rounded-lg bg-black/70 text-white opacity-0 group-hover:opacity-100 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    {idx === 0 && (
                      <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-blue-600 text-white text-[9px] font-bold">
                        Asosiy
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Video-tur + 4K 3D Maket Yo'riqnomasi */}
            <div className="p-4 rounded-2xl border border-blue-200 bg-gradient-to-br from-slate-50 to-blue-50/60 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                    <Video className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold text-slate-900">4K 3D Virtual Tur uchun Video-tur (Ixtiyoriy)</p>
                    <p className="text-[11px] text-slate-600">Maksimal 3 daqiqa (180 soniya) va 100 MB • Tavsiya: 4K / Full HD (60fps)</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {videoFile && (
                    <span className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4" /> {videoDuration}s
                    </span>
                  )}
                  <label className="px-3.5 py-2 rounded-xl bg-white border border-blue-300 text-xs font-extrabold text-blue-700 hover:bg-blue-50 cursor-pointer shadow-xs">
                    {videoFile ? 'Boshqa video' : 'Video yuklash'}
                    <input
                      type="file"
                      accept="video/*,.mp4,.mov,.webm,.m4v,.3gp"
                      onChange={handleVideoSelect}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
              <div className="mt-2">
                <input
                  type="url"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="Eng tezi: YouTube / Shorts / MP4 havola qo‘ying (0.1 soniyada yuklanadi!)"
                  className="w-full px-3 py-2 rounded-xl border border-blue-200 bg-white text-xs font-semibold focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
              {videoPreview && !videoUrl.trim() && (
                <div className="mt-3 relative rounded-xl overflow-hidden bg-black border border-slate-300">
                  <video src={videoPreview} controls playsInline className="w-full max-h-56 object-contain" />
                  <button
                    type="button"
                    onClick={() => {
                      URL.revokeObjectURL(videoPreview);
                      setVideoPreview('');
                      setVideoFile(null);
                      setVideoDuration(0);
                    }}
                    className="absolute top-2 right-2 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold shadow cursor-pointer"
                  >
                    O‘chirish
                  </button>
                </div>
              )}

              {/* Aqlli Suratga Olish Yo'riqnomasi */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-blue-200/70">
                <div className="p-2.5 rounded-xl bg-white/80 border border-blue-100 text-[11px] font-semibold text-slate-700">
                  📱 <b>Gorizontal ushlang:</b> 4K 3D maket tiniq chiqishi uchun telefonni yonboshlab oling.
                </div>
                <div className="p-2.5 rounded-xl bg-white/80 border border-blue-100 text-[11px] font-semibold text-slate-700">
                  🔄 <b>Sekin 360° aylaning:</b> Har bir xona o‘rtasida turib keskin silkitmasdan aylaning.
                </div>
                <div className="p-2.5 rounded-xl bg-white/80 border border-blue-100 text-[11px] font-semibold text-slate-700">
                  💡 <b>Chiroqlarni yoqing:</b> Yorug‘lik 4K detallashtirish uchun juda muhim.
                </div>
              </div>
            </div>
          </section>

          {/* D. Manzil va Xarita */}
          <section className="space-y-4">
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-blue-600" />
              D. Manzil va Lokatsiya (Ikki tomonlama)
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Viloyat / Shahar *</label>
                <select
                  value={region}
                  onChange={(e) => handleRegionChange(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold"
                >
                  {Object.keys(REGIONS_DATA).map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tuman / Shahar *</label>
                <select
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold"
                >
                  {districts.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">MFY / Ko‘cha nomi *</label>
                <input
                  type="text"
                  required
                  value={mahallaStreet}
                  onChange={(e) => setMahallaStreet(e.target.value)}
                  placeholder="Masalan: Amir Temur ko‘chasi, 45-uy"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Mo‘ljal (Orientir)</label>
                <input
                  type="text"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="Masalan: Bodomzor metrosi yonida"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>

            <MapComponent
              mode="picker"
              center={coords}
              selectedCoords={coords}
              onSelectCoords={(lat, lng) => setCoords([lat, lng])}
              heightClass="h-64"
            />
          </section>

          <div className="pt-2 space-y-2 border-t border-slate-200">
            {submitting && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                  <span>{uploadStage || 'Yuklanmoqda...'}</span>
                  <span className="text-blue-700">{uploadProgress}%</span>
                </div>
                <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-blue-600 h-2 transition-all duration-200 rounded-full"
                    style={{ width: `${uploadProgress || 5}%` }}
                  />
                </div>
              </div>
            )}
            <div className="flex items-center justify-end gap-2.5 flex-wrap">
              {submitting && videoXhrRef.current && (
                <button
                  type="button"
                  onClick={() => videoXhrRef.current?.abort()}
                  className="px-4 py-2.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs font-extrabold cursor-pointer"
                >
                  Videoni o‘tkazib yuborish →
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                Bekor qilish
              </button>
              <button
                type="submit"
                disabled={!hasEnoughImages || submitting}
                className={`px-6 py-3 rounded-xl text-sm font-extrabold text-white transition ${
                  !hasEnoughImages || submitting
                    ? 'bg-slate-400 cursor-not-allowed'
                    : 'bg-blue-600 hover:bg-blue-700 cursor-pointer shadow-md'
                }`}
              >
                {submitting ? `Yuklanmoqda... ${uploadProgress}%` : 'E’lonni chop etish'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
