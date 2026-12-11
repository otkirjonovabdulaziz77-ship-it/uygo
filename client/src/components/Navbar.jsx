import React from 'react';
import { useAuth } from '../context/AuthContext';
import {
  Home, PlusCircle, Heart, ShieldCheck, LogOut, LogIn, Repeat, Building2, Search
} from 'lucide-react';

export const Navbar = ({
  onOpenAuth,
  onOpenAddListing,
  currentView,
  setView,
}) => {
  const { user, logout, switchMode } = useAuth();

  const handleSwitchMode = async () => {
    if (!user) return;
    const next = user.active_mode === 'owner' ? 'seeker' : 'owner';
    await switchMode(next);
    if (next === 'owner') setView('owner');
    else setView('home');
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        {/* Logo (IsuzuGo style) */}
        <button
          onClick={() => setView('home')}
          className="flex items-center gap-2.5 group cursor-pointer"
        >
          <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-sm group-hover:bg-blue-700 transition">
            <Home className="w-5 h-5" />
          </div>
          <div className="text-left">
            <span className="text-xl font-black tracking-tight text-slate-900">
              Uy<span className="text-blue-600">Go</span>
            </span>
            <span className="hidden sm:block text-[10px] font-bold uppercase tracking-widest text-slate-400 -mt-1">
              Ko‘chmas Mulk
            </span>
          </div>
        </button>

        {/* Nav Actions */}
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            onClick={() => setView('home')}
            className={`px-3 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition cursor-pointer ${
              currentView === 'home'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Search className="w-4 h-4" />
            <span className="hidden md:inline">Uylar</span>
          </button>

          {user && (
            <button
              onClick={() => setView('favorites')}
              className={`px-3 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition cursor-pointer ${
                currentView === 'favorites'
                  ? 'bg-rose-50 text-rose-600 border border-rose-200'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Heart className="w-4 h-4" />
              <span className="hidden md:inline">Saqlanganlar</span>
            </button>
          )}

          {/* 1-tugma bilan rejim almashtirish: Uy qidiruvchi <-> Uy beruvchi */}
          {user && user.role !== 'admin' && (
            <button
              onClick={handleSwitchMode}
              title="Rejimni bir tugma bilan almashtirish"
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition cursor-pointer ${
                user.active_mode === 'owner'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                  : 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {user.active_mode === 'owner' ? 'Uy beruvchi rejimi' : 'Uy qidiruvchi rejimi'}
              </span>
            </button>
          )}

          {/* Uy beruvchi kabineti va + E'lon qo'shish */}
          {user && (user.active_mode === 'owner' || user.role === 'owner') && user.role !== 'admin' && (
            <>
              <button
                onClick={() => setView('owner')}
                className={`px-3 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  currentView === 'owner'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-700 bg-slate-100 hover:bg-slate-200'
                }`}
              >
                <Building2 className="w-4 h-4" />
                <span className="hidden lg:inline">Mening uylarim</span>
              </button>
              <button
                onClick={onOpenAddListing}
                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                <span>E’lon qo‘shish</span>
              </button>
            </>
          )}

          {/* Admin Panel tugmasi */}
          {user?.role === 'admin' && (
            <button
              onClick={() => setView('admin')}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-1.5 transition cursor-pointer ${
                currentView === 'admin'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Admin Panel</span>
            </button>
          )}

          {/* Kirish / Chiqish */}
          {user ? (
            <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
              <div className="hidden sm:block text-right">
                <p className="text-xs font-extrabold text-slate-900 leading-tight">{user.full_name}</p>
                <p className="text-[10px] font-semibold text-slate-500">{user.phone}</p>
              </div>
              <button
                onClick={logout}
                title="Chiqish"
                className="p-2 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={onOpenAuth}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>Kirish</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
