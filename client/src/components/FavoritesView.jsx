import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { ListingCard } from './ListingCard';
import { Heart } from 'lucide-react';

export const FavoritesView = ({ onOpenDetail }) => {
  const { token } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadFavorites = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/listings/user/favorites', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      setItems(Array.isArray(data) ? data : []);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadFavorites();
  }, [loadFavorites]);

  const handleToggleFavorite = async (id) => {
    await fetch(`/api/listings/${id}/favorite`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2.5">
        <Heart className="w-6 h-6 text-rose-500 fill-rose-500" />
        <h1 className="text-xl font-black text-slate-900">Saqlangan e’lonlar</h1>
      </div>

      {loading ? (
        <p className="text-sm font-bold text-slate-500 py-10 text-center">Yuklanmoqda...</p>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-sm font-bold text-slate-500">
          Sizda hali saqlangan e’lonlar yo‘q.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {items.map((item) => (
            <ListingCard
              key={item.id}
              listing={item}
              onOpenDetail={onOpenDetail}
              onToggleFavorite={handleToggleFavorite}
              isFavorited={true}
            />
          ))}
        </div>
      )}
    </div>
  );
};
