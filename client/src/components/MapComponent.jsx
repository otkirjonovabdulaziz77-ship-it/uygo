import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { formatPrice } from '../data/uzbekistan';

// Leaflet default icon muammosini hal qilish
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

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
  const layerGroupRef = useRef(null);
  const pickerMarkerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    if (mode === 'picker') {
      const initial = selectedCoords || center;
      pickerMarkerRef.current = L.marker(initial, { draggable: true }).addTo(map);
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

  // Center o'zgarganda xaritani siljitish
  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.setView(center, zoom);
    if (mode === 'picker' && pickerMarkerRef.current && selectedCoords) {
      pickerMarkerRef.current.setLatLng(selectedCoords);
    }
  }, [center[0], center[1], zoom]);

  // Search/Detail rejimida markerlarni chizish
  useEffect(() => {
    if (!mapRef.current || !layerGroupRef.current) return;
    layerGroupRef.current.clearLayers();

    if (mode === 'detail' && selectedCoords) {
      L.marker(selectedCoords).addTo(layerGroupRef.current);
      return;
    }

    if (mode === 'search') {
      listings.forEach((item) => {
        if (!item.latitude || !item.longitude) return;
        const priceLabel = formatPrice(item.price, item.currency);
        const icon = L.divIcon({
          className: '',
          html: `<div class="price-marker-pin ${item.is_vip ? 'vip' : ''}">${priceLabel}</div>`,
          iconSize: [90, 28],
          iconAnchor: [45, 14],
        });
        const marker = L.marker([item.latitude, item.longitude], { icon });
        marker.on('click', () => onSelectListing?.(item));
        marker.bindTooltip(`${item.title} (${item.rooms} xona)`, { direction: 'top', offset: [0, -10] });
        marker.addTo(layerGroupRef.current);
      });
    }
  }, [listings, mode, selectedCoords]);

  return (
    <div className={`w-full ${heightClass} rounded-2xl overflow-hidden border border-slate-200 shadow-xs relative`}>
      <div ref={containerRef} className="w-full h-full" />
      {mode === 'picker' && (
        <div className="absolute bottom-3 left-3 z-20 bg-white/95 backdrop-blur-xs px-3 py-1.5 rounded-xl border border-slate-200 text-[11px] font-bold text-slate-700 shadow-sm">
          Xaritadan uyning aniq nuqtasini bosing yoki markerni suring
        </div>
      )}
    </div>
  );
};
