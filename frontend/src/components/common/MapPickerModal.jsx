import { useEffect, useRef, useState, useCallback } from 'react';
import { X, MapPin, Search, Navigation, CheckCircle2, Loader2 } from 'lucide-react';

function useLeafletCSS() {
  useEffect(() => {
    if (!document.getElementById('leaflet-css')) {
      const link = document.createElement('link');
      link.id = 'leaflet-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }
  }, []);
}

const DEFAULT_CENTER = [41.311081, 69.240562];

export function MapPickerModal({ isOpen, onClose, onConfirm, initialLocation }) {
  useLeafletCSS();

  const mapRef = useRef(null);
  const leafletMapRef = useRef(null);
  const markerRef = useRef(null);
  const [coords, setCoords] = useState(
    initialLocation?.lat && initialLocation?.lng
      ? [initialLocation.lat, initialLocation.lng]
      : null
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [address, setAddress] = useState('');

  const updateMarker = useCallback((latlng, L) => {
    const map = leafletMapRef.current;
    if (!map) return;

    if (markerRef.current) {
      markerRef.current.setLatLng(latlng);
    } else {
      const customIcon = L.divIcon({
        html: `
          <div style="
            width:40px; height:40px;
            display:flex; align-items:center; justify-content:center;
            filter: drop-shadow(0 4px 6px rgba(0,0,0,0.3));
            animation: markerDrop 0.3s ease-out;
          ">
            <svg viewBox="0 0 40 48" width="40" height="48" xmlns="http://www.w3.org/2000/svg">
              <circle cx="20" cy="18" r="17" fill="#2563eb" stroke="white" stroke-width="3"/>
              <circle cx="20" cy="18" r="8" fill="white"/>
              <polygon points="20,48 10,28 30,28" fill="#2563eb"/>
            </svg>
          </div>
        `,
        className: '',
        iconSize: [40, 48],
        iconAnchor: [20, 48],
      });

      markerRef.current = L.marker(latlng, {
        icon: customIcon,
        draggable: true,
      }).addTo(map);

      markerRef.current.on('dragend', (e) => {
        const pos = e.target.getLatLng();
        setCoords([pos.lat, pos.lng]);
        reverseGeocode(pos.lat, pos.lng);
      });
    }

    setCoords([latlng.lat, latlng.lng]);
    reverseGeocode(latlng.lat, latlng.lng);
  }, []);

  const reverseGeocode = async (lat, lng) => {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`,
        { headers: { 'Accept-Language': 'uz,ru' } }
      );
      const data = await res.json();
      setAddress(data.display_name || `${lat.toFixed(6)}, ${lng.toFixed(6)}`);
    } catch {
      setAddress(`${lat.toFixed(6)}, ${lng.toFixed(6)}`);
    }
  };

  useEffect(() => {
    if (!isOpen || !mapRef.current) return;

    let map;
    let destroyed = false;

    const init = async () => {
      const L = (await import('leaflet')).default;
      if (destroyed || leafletMapRef.current) return;

      const center = coords || DEFAULT_CENTER;

      map = L.map(mapRef.current, {
        center,
        zoom: coords ? 15 : 12,
        zoomControl: false,
      });

      L.control.zoom({ position: 'bottomright' }).addTo(map);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap',
        maxZoom: 19,
      }).addTo(map);

      map.on('click', (e) => {
        updateMarker(e.latlng, L);
      });

      leafletMapRef.current = map;

      if (coords) {
        updateMarker({ lat: coords[0], lng: coords[1] }, L);
      }
    };

    const timer = setTimeout(init, 100);

    return () => {
      destroyed = true;
      clearTimeout(timer);
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
        markerRef.current = null;
      }
    };
  }, [isOpen]);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim() || !leafletMapRef.current) return;

    setIsSearching(true);
    try {
      const L = (await import('leaflet')).default;
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(searchQuery)}&format=json&limit=1`,
        { headers: { 'Accept-Language': 'uz,ru' } }
      );
      const data = await res.json();
      if (data[0]) {
        const latlng = { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
        leafletMapRef.current.flyTo([latlng.lat, latlng.lng], 16, { duration: 1 });
        updateMarker(latlng, L);
      } else {
      }
    } catch {
    } finally {
      setIsSearching(false);
    }
  };

  const handleMyLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const L = (await import('leaflet')).default;
      const latlng = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      leafletMapRef.current?.flyTo([latlng.lat, latlng.lng], 16, { duration: 1 });
      updateMarker(latlng, L);
    });
  };

  const handleConfirm = () => {
    if (!coords) return;
    onConfirm({ lat: coords[0], lng: coords[1] });
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />

      <div className="relative w-full max-w-3xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col"
        style={{ height: 'min(85vh, 600px)' }}>

        <div className="flex items-center gap-3 px-5 py-4 border-b border-slate-100 bg-white z-10 shrink-0">
          <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-blue-50">
            <MapPin size={18} className="text-blue-600" />
          </div>
          <div className="flex-1">
            <h2 className="text-sm font-semibold text-slate-900">Локацияни харитадан белгиланг</h2>
            <p className="text-xs text-slate-400 mt-0.5">Харитага bosing ёки маркерни sudrab белгиланг</p>
          </div>
          <button
            onClick={onClose}
            className="flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSearch} className="flex items-center gap-2 px-4 py-3 border-b border-slate-100 bg-slate-50/80 shrink-0">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Манзил ёки жой номини киритинг..."
              className="w-full pl-9 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-50 transition-all"
            />
          </div>
          <button
            type="submit"
            disabled={isSearching}
            className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-xl hover:bg-blue-700 disabled:opacity-60 transition-colors"
          >
            {isSearching ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
            Қидириш
          </button>
          <button
            type="button"
            onClick={handleMyLocation}
            className="flex items-center justify-center w-9 h-9 bg-white border border-slate-200 rounded-xl text-slate-500 hover:text-blue-600 hover:border-blue-300 transition-colors"
            title="Менинг жойим"
          >
            <Navigation size={15} />
          </button>
        </form>

        <div className="relative flex-1 min-h-0">
          <div ref={mapRef} className="w-full h-full" />

          {!coords && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-[1000] pointer-events-none">
              <div className="flex items-center gap-2 px-4 py-2.5 bg-white/95 backdrop-blur rounded-xl shadow-lg border border-slate-100">
                <MapPin size={14} className="text-blue-500 shrink-0" />
                <span className="text-xs font-medium text-slate-600">Харитага bosib локация белгиланг</span>
              </div>
            </div>
          )}
        </div>

        <div className="shrink-0 px-5 py-4 border-t border-slate-100 bg-white flex items-center justify-between gap-3">
          <div className="flex-1 min-w-0">
            {coords ? (
              <div>
                <div className="flex items-center gap-1.5">
                  <div className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                  <span className="text-xs font-semibold text-emerald-700">
                    {coords[0].toFixed(6)}, {coords[1].toFixed(6)}
                  </span>
                </div>
                {address && (
                  <p className="text-[11px] text-slate-400 mt-0.5 truncate">{address}</p>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-400">Ҳали локация танланмаган</p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors"
            >
              Бекор
            </button>
            <button
              onClick={handleConfirm}
              disabled={!coords}
              className="flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <CheckCircle2 size={15} />
              Тасдиқлаш
            </button>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes markerDrop {
          from { transform: translateY(-20px) scale(0.8); opacity: 0; }
          to { transform: translateY(0) scale(1); opacity: 1; }
        }
      `}</style>
    </div>
  );
}
