import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { PlusCircle, Trash2, MapPin, Eye, Clock, CheckCircle2, XCircle } from 'lucide-react';
import { AVAILABILITY_LABELS, formatPrice } from '../data/uzbekistan';

export const OwnerCabinet = ({ onOpenAddListing, onOpenDetail }) => {
  const { token } = useAuth();
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadMy = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/listings/my', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      setListings(Array.isArray(data) ? data : []);
    } catch {
      setListings([]);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadMy();
  }, [loadMy]);

  const handleStatusChange = async (id, availability_status) => {
    const res = await fetch(`/api/listings/${id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ availability_status }),
    });
    if (res.ok) {
      setListings((prev) =>
        prev.map((l) => (l.id === id ? { ...l, availability_status } : l))
      );
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('E’lonni va uning barcha rasm/videolarini o‘chirishni tasdiqlaysizmi?')) return;
    const res = await fetch(`/api/listings/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setListings((prev) => prev.filter((l) => l.id !== id));
    }
  };

  const modBadge = (status) => {
    if (status === 'approved') {
      return (
        <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-extrabold flex items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5" /> Tasdiqlangan
        </span>
      );
    }
    if (status === 'rejected') {
      return (
        <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 text-[11px] font-extrabold flex items-center gap-1">
          <XCircle className="w-3.5 h-3.5" /> Rad etilgan
        </span>
      );
    }
    return (
      <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-extrabold flex items-center gap-1">
        <Clock className="w-3.5 h-3.5" /> Moderatsiyada
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-slate-900 to-blue-900 rounded-3xl p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
        <div>
          <h1 className="text-xl sm:text-2xl font-black">Uy beruvchi kabineti</h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            E’lonlaringizni boshqaring, holatini yangilang yoki yangi uy joylang (kamida 7 ta rasm bilan).
          </p>
        </div>
        <button
          onClick={onOpenAddListing}
          className="px-5 py-3.5 rounded-2xl bg-blue-500 hover:bg-blue-400 text-white font-black text-sm flex items-center justify-center gap-2 shadow-md transition cursor-pointer shrink-0"
        >
          <PlusCircle className="w-5 h-5" />
          E’lon qo‘shish (+)
        </button>
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm font-bold text-slate-500">Yuklanmoqda...</div>
      ) : listings.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3">
          <p className="text-base font-extrabold text-slate-700">Hozircha e’lonlaringiz yo‘q</p>
          <p className="text-xs text-slate-500">Birinchi uyingizni qo‘shing va minglab mijozlarga ko‘rsating.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {listings.map((item) => (
            <div
              key={item.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-4 shadow-xs"
            >
              <img
                src={item.images?.[0]?.url || 'https://placehold.co/300x200'}
                alt=""
                onClick={() => onOpenDetail(item)}
                className="w-full sm:w-36 h-32 rounded-xl object-cover cursor-pointer shrink-0"
              />
              <div className="flex-1 flex flex-col justify-between space-y-2">
                <div>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    {modBadge(item.moderation_status)}
                    <span className="text-xs font-bold text-slate-400 flex items-center gap-1">
                      <Eye className="w-3.5 h-3.5" /> {item.views_count || 0}
                    </span>
                  </div>
                  <h3
                    onClick={() => onOpenDetail(item)}
                    className="font-extrabold text-sm text-slate-900 mt-1.5 cursor-pointer hover:text-blue-600 line-clamp-1"
                  >
                    {item.title}
                  </h3>
                  <p className="text-sm font-black text-blue-600 mt-0.5">
                    {formatPrice(item.price, item.currency)}
                  </p>
                  <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3.5 h-3.5" /> {item.region}, {item.district}
                  </p>
                  {item.moderation_status === 'rejected' && item.rejection_reason && (
                    <p className="text-[11px] font-bold text-rose-600 mt-1">
                      Sabab: {item.rejection_reason}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <select
                    value={item.availability_status}
                    onChange={(e) => handleStatusChange(item.id, e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl border border-slate-300 text-xs font-bold bg-slate-50"
                  >
                    {Object.entries(AVAILABILITY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{v.label}</option>
                    ))}
                  </select>
                  <button
                    onClick={() => handleDelete(item.id)}
                    className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 cursor-pointer"
                    title="O‘chirish"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
