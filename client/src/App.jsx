import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { AuthModal } from './components/AuthModal';
import { SearchHome } from './components/SearchHome';
import { OwnerCabinet } from './components/OwnerCabinet';
import { FavoritesView } from './components/FavoritesView';
import { AdminPanel } from './components/AdminPanel';
import { AddListingModal } from './components/AddListingModal';
import { ListingDetailModal } from './components/ListingDetailModal';
import { Home } from 'lucide-react';

const MainApp = () => {
  const { user, loading } = useAuth();
  const [view, setView] = useState('home'); // 'home' | 'owner' | 'favorites' | 'admin'
  const [authOpen, setAuthOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [detailId, setDetailId] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center space-y-2">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-extrabold uppercase tracking-widest text-slate-500">UyGo...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-between">
      <div>
        <Navbar
          onOpenAuth={() => setAuthOpen(true)}
          onOpenAddListing={() => {
            if (!user) setAuthOpen(true);
            else setAddOpen(true);
          }}
          currentView={view}
          setView={setView}
        />

        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {view === 'admin' && user?.role === 'admin' ? (
            <AdminPanel onOpenDetail={(item) => setDetailId(item.id)} />
          ) : view === 'owner' && user ? (
            <OwnerCabinet
              key={refreshKey}
              onOpenAddListing={() => setAddOpen(true)}
              onOpenDetail={(item) => setDetailId(item.id)}
            />
          ) : view === 'favorites' && user ? (
            <FavoritesView onOpenDetail={(item) => setDetailId(item.id)} />
          ) : (
            <SearchHome
              key={refreshKey}
              onOpenDetail={(item) => setDetailId(item.id)}
              onOpenAuth={() => setAuthOpen(true)}
            />
          )}
        </main>
      </div>

      <footer className="bg-slate-900 text-slate-400 py-8 border-t border-slate-800 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center text-white">
              <Home className="w-4 h-4" />
            </div>
            <span className="font-black text-white text-base">
              Uy<span className="text-blue-500">Go</span>
            </span>
            <span className="text-slate-500 ml-2">• IsuzuGo arxitekturasi asosida</span>
          </div>
          <p>© {new Date().getFullYear()} UyGo. O‘zbekiston ko‘chmas mulk platformasi.</p>
        </div>
      </footer>

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
      <AddListingModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onCreated={() => setRefreshKey((k) => k + 1)}
      />
      <ListingDetailModal
        listingId={detailId}
        onClose={() => setDetailId(null)}
        onOpenAuth={() => setAuthOpen(true)}
      />
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <MainApp />
    </AuthProvider>
  );
}
