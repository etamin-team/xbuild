import { useEffect, useRef } from 'react';

export function StaticMap({ lat, lng }) {
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);

  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return;
    let destroyed = false;

    const init = async () => {
      if (!document.getElementById('leaflet-css')) {
        const link = document.createElement('link');
        link.id = 'leaflet-css';
        link.rel = 'stylesheet';
        link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        document.head.appendChild(link);
      }

      const L = (await import('leaflet')).default;
      if (destroyed || mapInstanceRef.current) return;

      const map = L.map(mapRef.current, {
        center: [lat, lng],
        zoom: 15,
        zoomControl: true,
        scrollWheelZoom: false,
        dragging: true,
        attributionControl: false,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);

      const icon = L.divIcon({
        html: `<div style="width:36px;height:44px;filter:drop-shadow(0 4px 6px rgba(0,0,0,.35))">
          <svg viewBox="0 0 40 48" xmlns="http://www.w3.org/2000/svg">
            <circle cx="20" cy="18" r="17" fill="#2563eb" stroke="white" stroke-width="3"/>
            <circle cx="20" cy="18" r="8" fill="white"/>
            <polygon points="20,48 10,28 30,28" fill="#2563eb"/>
          </svg></div>`,
        className: '',
        iconSize: [36, 44],
        iconAnchor: [18, 44],
      });

      L.marker([lat, lng], { icon }).addTo(map);
      mapInstanceRef.current = map;
    };

    init();
    return () => {
      destroyed = true;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [lat, lng]);

  return <div ref={mapRef} className="w-full h-full rounded-xl" />;
}
