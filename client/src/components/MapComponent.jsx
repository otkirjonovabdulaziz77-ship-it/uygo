import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { formatPrice } from '../data/uzbekistan';

const GOOGLE_LAYER_URLS = {
  street: 'https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
  hybrid: 'https://{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}',
  terrain: 'https://{s}.google.com/vt/lyrs=p&x={x}&y={y}&z={z}',
};

const GOOGLE_TILE_OPTS = {
  maxZoom: 20,
  subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
  attribution: '&copy; Google Maps',
};

function createTeardropIcon({ icon = '🏠', label = '', variant = 'home', pulse = false }) {
  const safeLabel = label
    ? String(label).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]))
    : '';
  const cls = variant === 'vip' ? 'vip' : variant === 'picker' ? 'picker' : variant === 'gps' ? 'gps' : '';
  return L.divIcon({
    className: '',
    html: `
      <div class="uygo-drop-wrap ${cls}">
        ${safeLabel ? `<div class="uygo-drop-price">${safeLabel}</div>` : ''}
        ${pulse ? '<div class="uygo-drop-pulse"></div>' : ''}
        <div class="uygo-drop-shadow"></div>
        <div class="uygo-drop-body">
          <span class="uygo-drop-icon">${icon}</span>
        </div>
      </div>
    `,
    iconSize: [46, 58],
    iconAnchor: [23, 56],
    popupAnchor: [0, -54],
  });
}

export const MapComponent = ({
  mode = 'search', // 'search' | 'picker' | 'detail'
  center = [41.2995, 69.2401],
  zoom = 12,
  listings = [],
  selectedCoords = null,
  onSelectCoords = null,
  onSelectListing = null,
  heightClass = 'h-80',
}) => {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const baseLayerRef = useRef(null);
  const layerGroupRef = useRef(null);
  const pickerMarkerRef = useRef(null);
  const gpsMarkerRef = useRef(null);
  const [layerMode, setLayerMode] = useState('street');

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom,
      scrollWheelZoom: true,
    });

    baseLayerRef.current = L.tileLayer(GOOGLE_LAYER_URLS.street, GOOGLE_TILE_OPTS).addTo(map);
    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    if (mode === 'picker') {
      const initial = selectedCoords || center;
      pickerMarkerRef.current = L.marker(initial, {
        draggable: true,
        icon: createTeardropIcon({ icon: '🏠', label: 'Shu uy', variant: 'picker', pulse: true }),
      }).addTo(map);
      pickerMarkerRef.current.on('dragend', (e) => {
        const { lat, lng } = e.target.getLatLng();
        onSelectCoords?.(Number(lat.toFixed(6)), Number(lng.toFixed(6)));
      });
      map.on('click', (e) => {
        const { lat, lng } = e.latlng;
        pickerMarkerRef.current.setLatLng([lat, lng]);
        onSelectCoords?.(Number(lat.toFixed(6)), Number(lng.toFixed(6)));
      });
    }

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Switch Google Maps layer cleanly (street / hybrid satellite / terrain)
  const changeLayer = (nextMode) => {
    setLayerMode(nextMode);
    if (!mapRef.current) return;
    if (baseLayerRef.current) mapRef.current.removeLayer(baseLayerRef.current);
    baseLayerRef.current = L.tileLayer(GOOGLE_LAYER_URLS[nextMode] || GOOGLE_LAYER_URLS.street, GOOGLE_TILE_OPTS).addTo(mapRef.current);
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation || !mapRef.current) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      const { latitude: lat, longitude: lng } = pos.coords;
      if (gpsMarkerRef.current) mapRef.current.removeLayer(gpsMarkerRef.current);
      gpsMarkerRef.current = L.marker([lat, lng], {
        icon: createTeardropIcon({ icon: '📍', label: 'Siz', variant: 'gps', pulse: true }),
      }).addTo(mapRef.current);
      mapRef.current.flyTo([lat, lng], 15, { duration: 0.7 });
      if (mode === 'picker' && pickerMarkerRef.current) {
        pickerMarkerRef.current.setLatLng([lat, lng]);
        onSelectCoords?.(Number(lat.toFixed(6)), Number(lng.toFixed(6)));
      }
    });
  };

  const handleFitAll = () => {
    if (!mapRef.current) return;
    const pts = listings.filter((x) => x.latitude && x.longitude).map((x) => [x.latitude, x.longitude]);
    if (pts.length > 1) mapRef.current.fitBounds(pts, { padding: [55, 55], maxZoom: 15 });
    else if (pts.length === 1) mapRef.current.flyTo(pts[0], 15, { duration: 0.6 });
  };

  // Center o'zgarganda xaritani siljitish
  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.setView(center, zoom);
    if (mode === 'picker' && pickerMarkerRef.current && selectedCoords) {
      pickerMarkerRef.current.setLatLng(selectedCoords);
    }
  }, [center[0], center[1], zoom]);

  // Search/Detail rejimida tomchi ("pin-drop") uy markerlarini chizish
  useEffect(() => {
    if (!mapRef.current || !layerGroupRef.current) return;
    layerGroupRef.current.clearLayers();

    if (mode === 'detail' && selectedCoords) {
      L.marker(selectedCoords, {
        icon: createTeardropIcon({ icon: '🏠', label: 'Manzil', variant: 'vip', pulse: true }),
      }).addTo(layerGroupRef.current);
      return;
    }

    if (mode === 'search') {
      const boundsPts = [];
      listings.forEach((item) => {
        if (!item.latitude || !item.longitude) return;
        const priceLabel = formatPrice(item.price, item.currency);
        const icon = createTeardropIcon({
          icon: item.is_vip ? '⭐' : '🏠',
          label: priceLabel,
          variant: item.is_vip ? 'vip' : 'home',
          pulse: Boolean(item.is_vip),
        });
        const marker = L.marker([item.latitude, item.longitude], { icon });
        marker.on('click', () => onSelectListing?.(item));
        marker.bindTooltip(
          `<b>${item.title}</b><br/>${item.rooms} xona • ${item.area_sqm || ''} m² • ${priceLabel}`,
          { direction: 'top', offset: [0, -56] }
        );
        marker.addTo(layerGroupRef.current);
        boundsPts.push([item.latitude, item.longitude]);
      });

      if (boundsPts.length > 1) {
        mapRef.current.fitBounds(boundsPts, { padding: [55, 55], maxZoom: 15 });
      }
    }
  }, [listings, mode, selectedCoords]);

  return (
    <div className={`w-full ${heightClass} rounded-2xl overflow-hidden border border-slate-200 shadow-sm relative`}>
      <div ref={containerRef} className="w-full h-full" />

      {/* Google Maps Layer Switcher */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-1 bg-white/95 backdrop-blur-xs p-1 rounded-xl border border-slate-200 shadow-md">
        {[
          { id: 'street', label: '🗺️ Xarita' },
          { id: 'hybrid', label: '🛰️ Sun’iy' },
          { id: 'terrain', label: '⛰️ Relyef' },
        ].map((l) => (
          <button
            key={l.id}
            type="button"
            onClick={() => changeLayer(l.id)}
            className={`px-2 py-1 rounded-lg text-[10px] font-extrabold transition cursor-pointer ${
              layerMode === l.id ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {l.label}
          </button>
        ))}
      </div>

      {/* GPS & Fit All controls */}
      <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5">
        {mode === 'search' && listings.length > 1 && (
          <button
            type="button"
            onClick={handleFitAll}
            className="px-2.5 py-1.5 rounded-xl bg-white/95 hover:bg-white border border-slate-200 text-[11px] font-extrabold text-slate-700 shadow-md cursor-pointer"
          >
            Barchasi
          </button>
        )}
        <button
          type="button"
          onClick={handleLocateMe}
          title="Mening joylashuvim (GPS)"
          className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold shadow-md cursor-pointer"
        >
          📍 GPS
        </button>
      </div>

      {mode === 'picker' && (
        <div className="absolute bottom-3 left-3 z-20 bg-white/95 backdrop-blur-xs px-3 py-1.5 rounded-xl border border-slate-200 text-[11px] font-bold text-slate-700 shadow-sm">
          Xaritadan uyning aniq nuqtasini bosing yoki tomchini suring
        </div>
      )}
    </div>
  );
};
