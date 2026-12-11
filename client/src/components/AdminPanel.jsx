import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  ShieldCheck, Users, Activity, CheckCircle2, XCircle, Crown, Flag,
  Send, RotateCw, UserX, UserCheck, Settings, Eye, TrendingUp
} from 'lucide-react';
import { formatPrice } from '../data/uzbekistan';

export const AdminPanel = ({ onOpenDetail }) => {
  const { token } = useAuth();
  const [activeTab, setActiveTab] = useState('stats'); // 'stats' | 'moderation' | 'users' | 'reports' | 'broadcast' | 'settings'
  const [stats, setStats] = useState(null);
  const [listings, setListings] = useState([]);
  const [modFilter, setModFilter] = useState('pending');
  const [users, setUsers] = useState([]);
  const [reports, setReports] = useState([]);
  const [broadcastTarget, setBroadcastTarget] = useState('all');
  const [broadcastMsg, setBroadcastMsg] = useState('');
  const [supportPhone, setSupportPhone] = useState('');
  const [rejectId, setRejectId] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [toast, setToast] = useState(null);
  const [loading, setLoading] = useState(false);

  const showToast = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  };

  const loadStats = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/stats', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) setStats(await res.json());
    } catch {
      // ignore
    }
  }, [token]);

  const loadListings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/listings?status=${modFilter}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      setListings(Array.isArray(data) ? data : []);
    } finally {
      setLoading(false);
    }
  }, [token, modFilter]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/users', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      setUsers(Array.isArray(data) ? data : []);
    } finally {
      setLoading(false);
    }
  }, [token]);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/reports', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      setReports(Array.isArray(data) ? data : []);
    } finally {
      setLoading(false);
    }
  }, [token]);

  const loadSettings = useCallback(async () => {
    const res = await fetch('/api/admin/public-settings');
    const data = await res.json();
    setSupportPhone(data.support_phone || '');
  }, []);

  useEffect(() => {
    loadStats();
    if (activeTab === 'moderation') loadListings();
    else if (activeTab === 'users') loadUsers();
    else if (activeTab === 'reports') loadReports();
    else if (activeTab === 'settings') loadSettings();
  }, [activeTab, modFilter, loadStats, loadListings, loadUsers, loadReports, loadSettings]);

  const handleModerate = async (id, status, reason = '') => {
    const res = await fetch(`/api/admin/listings/${id}/moderate`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status, reason }),
    });
    if (res.ok) {
      showToast('ok', status === 'approved' ? 'E’lon tasdiqlandi va Telegram xabar yuborildi!' : 'E’lon rad etildi.');
      setRejectId(null);
      setRejectReason('');
      loadListings();
      loadStats();
    }
  };

  const handleToggleVip = async (id, currentVip) => {
    const res = await fetch(`/api/admin/listings/${id}/vip`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ is_vip: !currentVip, days: 7 }),
    });
    if (res.ok) {
      showToast('ok', !currentVip ? 'E’lon 7 kunga VIP/TOP ga ko‘tarildi!' : 'VIP maqomi olib tashlandi.');
      loadListings();
    }
  };

  const handleBlockUser = async (id, currentBlocked) => {
    const res = await fetch(`/api/admin/users/${id}/block`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ is_blocked: !currentBlocked, reason: !currentBlocked ? 'Qoidabuzarlik' : '' }),
    });
    if (res.ok) {
      showToast('ok', !currentBlocked ? 'Foydalanuvchi bloklandi.' : 'Blokdan chiqarildi.');
      loadUsers();
    }
  };

  const handleVerifyUser = async (id, currentVerified) => {
    const res = await fetch(`/api/admin/users/${id}/verify`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ is_verified: !currentVerified }),
    });
    if (res.ok) {
      showToast('ok', !currentVerified ? 'Ishonchli sotuvchi (Verified) nishoni berildi!' : 'Nishon olib tashlandi.');
      loadUsers();
    }
  };

  const handleBroadcast = async (e) => {
    e.preventDefault();
    const res = await fetch('/api/admin/broadcast', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ target: broadcastTarget, message: broadcastMsg }),
    });
    const data = await res.json();
    if (res.ok) {
      showToast('ok', `Yuborildi: ${data.sent} ta, Xato: ${data.failed} ta`);
      setBroadcastMsg('');
    } else {
      showToast('err', data.error);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    const res = await fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ support_phone: supportPhone }),
    });
    if (res.ok) showToast('ok', 'Sozlamalar saqlandi!');
  };

  return (
    <div className="space-y-6">
      {/* IsuzuGo-style Admin Header */}
      <div className="bg-slate-900 rounded-3xl p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-indigo-600 flex items-center justify-center">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-black">UyGo Admin Boshqaruv Markazi</h1>
            <p className="text-xs text-slate-400">Moderatsiya, VIP/Top, Foydalanuvchilar va Telegram Broadcast</p>
          </div>
        </div>
        <button
          onClick={loadStats}
          className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <RotateCw className="w-4 h-4" /> Yangilash
        </button>
      </div>

      {toast && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-bold border ${
            toast.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'stats', label: 'Statistika', icon: Activity },
          { id: 'moderation', label: `Moderatsiya (${stats?.listings_pending || 0})`, icon: CheckCircle2 },
          { id: 'users', label: 'Foydalanuvchilar', icon: Users },
          { id: 'reports', label: `Shikoyatlar (${stats?.open_reports || 0})`, icon: Flag },
          { id: 'broadcast', label: 'Telegram Broadcast', icon: Send },
          { id: 'settings', label: 'Sozlamalar', icon: Settings },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 border transition cursor-pointer ${
                activeTab === t.id
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-4 h-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* 1. STATS */}
      {activeTab === 'stats' && stats && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200">
              <p className="text-xs font-bold text-slate-500">Jami foydalanuvchilar</p>
              <p className="text-3xl font-black text-slate-900 mt-1">{stats.users_total}</p>
              <p className="text-[11px] text-slate-500 mt-1">
                Qidiruvchi: {stats.seekers_total} • Uy beruvchi: {stats.owners_total}
              </p>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200">
              <p className="text-xs font-bold text-slate-500">Faol e’lonlar</p>
              <p className="text-3xl font-black text-emerald-600 mt-1">{stats.listings_active}</p>
              <p className="text-[11px] text-slate-500 mt-1">Bugun qo‘shilgan: {stats.listings_today}</p>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200">
              <p className="text-xs font-bold text-slate-500">Moderatsiya kutmoqda</p>
              <p className="text-3xl font-black text-amber-600 mt-1">{stats.listings_pending}</p>
              <p className="text-[11px] text-slate-500 mt-1">Tekshirish talab etiladi</p>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200">
              <p className="text-xs font-bold text-slate-500">Sotilgan / Band qilingan</p>
              <p className="text-3xl font-black text-indigo-600 mt-1">{stats.listings_booked}</p>
              <p className="text-[11px] text-slate-500 mt-1">Ochiq shikoyatlar: {stats.open_reports}</p>
            </div>
          </div>

          {/* 7 kunlik grafik */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2 mb-4">
              <TrendingUp className="w-4 h-4 text-indigo-600" /> So‘nggi 7 kunlik e’lonlar dinamikasi
            </h3>
            {stats.chart?.length ? (
              <div className="flex items-end gap-3 h-40 pt-4">
                {stats.chart.map((c) => {
                  const maxVal = Math.max(...stats.chart.map((x) => Number(x.total)), 1);
                  const hPct = Math.max(12, Math.round((Number(c.total) / maxVal) * 100));
                  return (
                    <div key={c.day} className="flex-1 flex flex-col items-center gap-1.5">
                      <span className="text-xs font-black text-slate-700">{c.total}</span>
                      <div
                        style={{ height: `${hPct}%` }}
                        className="w-full max-w-[44px] rounded-t-xl bg-indigo-500"
                      />
                      <span className="text-[10px] font-bold text-slate-400">{c.day.slice(5)}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-400">Hozircha grafik ma’lumotlari yo‘q.</p>
            )}
          </div>
        </div>
      )}

      {/* 2. MODERATION & VIP */}
      {activeTab === 'moderation' && (
        <div className="space-y-4">
          <div className="flex gap-2">
            {[
              { id: 'pending', label: 'Kutilmoqda (Pending)' },
              { id: 'approved', label: 'Tasdiqlangan' },
              { id: 'rejected', label: 'Rad etilgan' },
              { id: 'all', label: 'Barchasi' },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setModFilter(f.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                  modFilter === f.id ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {loading ? (
            <p className="text-xs font-bold text-slate-500 py-8 text-center">Yuklanmoqda...</p>
          ) : listings.length === 0 ? (
            <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center text-sm font-bold text-slate-500">
              Bu bo‘limda e’lonlar yo‘q.
            </div>
          ) : (
            <div className="space-y-4">
              {listings.map((item) => (
                <div key={item.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                  <div className="flex flex-col md:flex-row justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-black text-slate-400">#{item.id}</span>
                        <h3 className="font-black text-base text-slate-900">{item.title}</h3>
                        {item.is_vip && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">
                            VIP / TOP
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-bold text-blue-600 mt-0.5">
                        {formatPrice(item.price, item.currency)} • {item.rooms} xona • {item.area_sqm} m²
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {item.region}, {item.district} | Egasi: {item.owner_name} ({item.owner_phone}) | Rasmlar: {item.images?.length || 0} ta
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => onOpenDetail(item)}
                        className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> Ko‘rish
                      </button>
                      <button
                        onClick={() => handleToggleVip(item.id, item.is_vip)}
                        className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer ${
                          item.is_vip ? 'bg-amber-500 text-white' : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        <Crown className="w-3.5 h-3.5" /> {item.is_vip ? 'VIP dan olish' : 'VIP / Top'}
                      </button>
                      {item.moderation_status !== 'approved' && (
                        <button
                          onClick={() => handleModerate(item.id, 'approved')}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Tasdiqlash
                        </button>
                      )}
                      {item.moderation_status !== 'rejected' && (
                        <button
                          onClick={() => setRejectId(item.id)}
                          className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Rad etish
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Thumbnail preview of 7+ images */}
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {(item.images || []).map((img) => (
                      <img key={img.id} src={img.url} alt="" className="w-20 h-14 rounded-lg object-cover shrink-0 border border-slate-200" />
                    ))}
                  </div>

                  {rejectId === item.id && (
                    <div className="flex gap-2 pt-2">
                      <input
                        type="text"
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Rad etish sababini yozing (foydalanuvchiga Telegramdan boradi)..."
                        className="flex-1 px-3 py-2 rounded-xl border border-rose-300 text-xs"
                      />
                      <button
                        onClick={() => handleModerate(item.id, 'rejected', rejectReason)}
                        className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
                      >
                        Yuborish
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3. USERS */}
      {activeTab === 'users' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
              <tr>
                <th className="p-3.5">Foydalanuvchi</th>
                <th className="p-3.5">Telefon</th>
                <th className="p-3.5">Rol</th>
                <th className="p-3.5">E’lonlar</th>
                <th className="p-3.5">Holat</th>
                <th className="p-3.5 text-right">Amallar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="p-3.5 font-bold text-slate-900">{u.full_name}</td>
                  <td className="p-3.5 font-semibold">{u.phone}</td>
                  <td className="p-3.5 uppercase font-bold text-slate-600">{u.role}</td>
                  <td className="p-3.5 font-bold">{u.listings_count}</td>
                  <td className="p-3.5">
                    {u.is_blocked ? (
                      <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-bold">Bloklangan</span>
                    ) : u.is_verified ? (
                      <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 font-bold">Verified</span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-bold">Oddiy</span>
                    )}
                  </td>
                  <td className="p-3.5 text-right space-x-2">
                    <button
                      onClick={() => handleVerifyUser(u.id, u.is_verified)}
                      className="px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 font-bold hover:bg-blue-100 cursor-pointer"
                    >
                      {u.is_verified ? 'Unverify' : 'Verify'}
                    </button>
                    {u.role !== 'admin' && (
                      <button
                        onClick={() => handleBlockUser(u.id, u.is_blocked)}
                        className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer inline-flex items-center gap-1 ${
                          u.is_blocked ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {u.is_blocked ? <UserCheck className="w-3.5 h-3.5" /> : <UserX className="w-3.5 h-3.5" />}
                        {u.is_blocked ? 'Ochish' : 'Ban'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 4. REPORTS */}
      {activeTab === 'reports' && (
        <div className="space-y-3">
          {reports.length === 0 ? (
            <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center text-sm font-bold text-slate-500">
              Shikoyatlar yo‘q.
            </div>
          ) : (
            reports.map((r) => (
              <div key={r.id} className="bg-white p-4 rounded-2xl border border-slate-200 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-black text-slate-900">{r.listing_title}</p>
                  <p className="text-xs font-bold text-rose-600">Sabab: {r.reason}</p>
                  <p className="text-[11px] text-slate-500">
                    Shikoyatchi: {r.reporter_name} ({r.reporter_phone}) • Holat: {r.status}
                  </p>
                </div>
                <button
                  onClick={() => onOpenDetail({ id: r.listing_id })}
                  className="px-3 py-2 rounded-xl bg-slate-100 text-xs font-bold cursor-pointer"
                >
                  E’lonni ko‘rish
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* 5. TELEGRAM BROADCAST */}
      {activeTab === 'broadcast' && (
        <form onSubmit={handleBroadcast} className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4 max-w-2xl">
          <h3 className="text-base font-black text-slate-900">Telegram Bot orqali ommaviy xabar (Broadcast)</h3>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Qabul qiluvchilar</label>
            <select
              value={broadcastTarget}
              onChange={(e) => setBroadcastTarget(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-bold"
            >
              <option value="all">Barcha foydalanuvchilar</option>
              <option value="seeker">Faqat Uy qidiruvchilar</option>
              <option value="owner">Faqat Uy beruvchilar</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Xabar matni (HTML ruxsat etiladi)</label>
            <textarea
              rows={4}
              required
              value={broadcastMsg}
              onChange={(e) => setBroadcastMsg(e.target.value)}
              placeholder="Yangi aksiyalar yoki muhim xabarni yozing..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-3 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-extrabold text-sm flex items-center gap-2 cursor-pointer"
          >
            <Send className="w-4 h-4" /> Telegramdan yuborish
          </button>
        </form>
      )}

      {/* 6. SETTINGS */}
      {activeTab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4 max-w-md">
          <h3 className="text-base font-black text-slate-900">Tizim sozlamalari</h3>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Qo‘llab-quvvatlash telefoni</label>
            <input
              type="text"
              value={supportPhone}
              onChange={(e) => setSupportPhone(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold"
            />
          </div>
          <button type="submit" className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-xs cursor-pointer">
            Saqlash
          </button>
        </form>
      )}
    </div>
  );
};
