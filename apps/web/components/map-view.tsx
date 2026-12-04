'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { formatMoney } from '@plateforme/shared';
import 'maplibre-gl/dist/maplibre-gl.css';

export interface Marker {
  ref?: string;
  title?: string;
  thumb?: string;
  bedrooms?: number;
  bathrooms?: number;
  price?: number;
  location: { lat: number; lng: number };
  radiusM?: number;
}

const OSM_STYLE = {
  version: 8 as const,
  sources: {
    osm: {
      type: 'raster' as const,
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© OpenStreetMap',
    },
  },
  layers: [{ id: 'osm', type: 'raster' as const, source: 'osm' }],
};

/**
 * Carte MapLibre. Fond OpenStreetMap pour le développement : le fournisseur de tuiles de production
 * passera par un adaptateur. Les positions sont toujours approximatives (R20).
 */
export function MapView({
  markers,
  center,
  height = 380,
  zone,
  flush,
}: {
  markers: Marker[];
  center?: { lat: number; lng: number };
  height?: number;
  zone?: boolean;
  flush?: boolean;
}) {
  const el = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<Marker | null>(null);
  useEffect(() => {
    let map: import('maplibre-gl').Map | undefined;
    let cancelled = false;
    const markerEls: HTMLButtonElement[] = [];
    void import('maplibre-gl').then((m) => {
      if (cancelled || !el.current) return;
      const c = center ?? markers[0]?.location ?? { lat: 6.3703, lng: 2.3912 };
      map = new m.Map({
        container: el.current,
        center: [c.lng, c.lat],
        zoom: zone ? 14.5 : 11.5,
        style: OSM_STYLE,
      });
      map.addControl(new m.NavigationControl({ showCompass: false }));
      map.on('click', () => setSelected(null));
      map.on('load', () => {
        if (zone) {
          const r = markers[0]?.radiusM ?? 300;
          const pts = Array.from({ length: 64 }, (_, i) => {
            const a = (i / 64) * 2 * Math.PI;
            return [
              c.lng + (r * Math.sin(a)) / (111320 * Math.cos((c.lat * Math.PI) / 180)),
              c.lat + (r * Math.cos(a)) / 111320,
            ];
          });
          map!.addSource('zone', {
            type: 'geojson',
            data: {
              type: 'Feature',
              properties: {},
              geometry: { type: 'Polygon', coordinates: [[...pts, pts[0]!]] },
            },
          });
          map!.addLayer({
            id: 'zone-fill',
            type: 'fill',
            source: 'zone',
            paint: { 'fill-color': '#0b4f3f', 'fill-opacity': 0.25 },
          });
          map!.addLayer({
            id: 'zone-line',
            type: 'line',
            source: 'zone',
            paint: { 'line-color': '#0b4f3f', 'line-width': 2 },
          });
        } else {
          for (const mk of markers) {
            const b = document.createElement('button');
            b.type = 'button';
            b.setAttribute(
              'aria-label',
              `${mk.title ?? 'Annonce'} — ${mk.price ? formatMoney(mk.price) : ''}`,
            );
            // Repère rond vert avec icône maison (maquette n°4)
            b.innerHTML =
              '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11.5 12 4l9 7.5M5.5 10v9.5h13V10M10 19.5v-5h4v5"/></svg>';
            b.style.cssText =
              'display:flex;align-items:center;justify-content:center;width:40px;height:40px;background:#0c4a3a;border:3px solid #fff;border-radius:9999px;box-shadow:0 3px 10px rgba(0,0,0,.35);cursor:pointer';
            b.addEventListener('click', (e) => {
              e.stopPropagation();
              markerEls.forEach((el) => (el.style.background = '#0c4a3a'));
              b.style.background = '#e6a94d';
              setSelected(mk);
            });
            markerEls.push(b);
            new m.Marker({ element: b }).setLngLat([mk.location.lng, mk.location.lat]).addTo(map!);
          }
        }
      });
    });
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [markers, center, zone]);
  return (
    <div className="relative">
      <div
        ref={el}
        style={{ height }}
        className={`w-full overflow-hidden ${flush ? '' : 'rounded-3xl border border-line'}`}
        role="img"
        aria-label="Carte de la zone"
      />
      {selected && (
        <Link
          href={`/fr/annonce/${selected.ref}`}
          className="absolute inset-x-3 bottom-3 flex gap-3 rounded-2xl bg-white p-3 shadow-card"
        >
          {selected.thumb && (
            <img
              src={selected.thumb}
              alt=""
              className="h-20 w-24 shrink-0 rounded-xl bg-line object-cover"
            />
          )}
          <span className="flex min-w-0 flex-col justify-center">
            <span className="truncate font-semibold">{selected.title}</span>
            <span className="font-bold text-brand">
              {selected.price ? formatMoney(selected.price) : ''}
            </span>
            <span className="text-sm text-muted">
              {selected.bedrooms ?? '–'} ch. · {selected.bathrooms ?? '–'} douche(s)
            </span>
          </span>
        </Link>
      )}
    </div>
  );
}

/** Sélecteur de point (position EXACTE, privée) : marqueur déplaçable. */
export function PointPicker({
  center,
  value,
  onChange,
}: {
  center: { lat: number; lng: number };
  value?: { lat: number; lng: number };
  onChange: (p: { lat: number; lng: number }) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    let map: import('maplibre-gl').Map | undefined;
    let dead = false;
    void import('maplibre-gl').then((m) => {
      if (dead || !el.current) return;
      const start = value ?? center;
      map = new m.Map({
        container: el.current,
        center: [start.lng, start.lat],
        zoom: 15,
        style: OSM_STYLE,
      });
      const mk = new m.Marker({ draggable: true, color: '#0b4f3f' })
        .setLngLat([start.lng, start.lat])
        .addTo(map);
      mk.on('dragend', () => cb.current({ lat: mk.getLngLat().lat, lng: mk.getLngLat().lng }));
      map.on('click', (e) => {
        mk.setLngLat(e.lngLat);
        cb.current({ lat: e.lngLat.lat, lng: e.lngLat.lng });
      });
    });
    return () => {
      dead = true;
      map?.remove();
    };
  }, [center.lat, center.lng]);
  return (
    <div
      ref={el}
      style={{ height: 300 }}
      className="w-full rounded-3xl border border-line"
      role="application"
      aria-label="Choisir l'emplacement du bien"
    />
  );
}
