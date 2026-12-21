'use client';

import React, { useEffect, useRef } from 'react';
import type { RideRecord } from '@/lib/types';
import { RIDE_STATUS_LABELS } from '@/lib/types';
import { formatCOP } from '@/lib/validation';

interface LiveTrackingMapProps {
  rides: RideRecord[];
}

export default function LiveTrackingMap({ rides }: LiveTrackingMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import('leaflet').Map | null>(null);
  const markersRef = useRef<import('leaflet').LayerGroup | null>(null);

  useEffect(() => {
    let active = true;
    async function initMap() {
      if (!containerRef.current || mapRef.current) return;
      const L = (await import('leaflet')).default;
      if (!active || !containerRef.current) return;

      const map = L.map(containerRef.current, {
        center: [4.4389, -75.2322],
        zoom: 13,
        zoomControl: true,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
        maxZoom: 19,
      }).addTo(map);

      markersRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
    }

    void initMap();
    return () => {
      active = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markersRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    async function updateMarkers() {
      if (!mapRef.current || !markersRef.current) return;
      const L = (await import('leaflet')).default;
      const layer = markersRef.current;
      layer.clearLayers();

      const validRides = rides.filter(
        (r) =>
          Number.isFinite(r.currentLat) &&
          Number.isFinite(r.currentLng) &&
          Math.abs(r.currentLat) <= 90 &&
          Math.abs(r.currentLng) <= 180
      );

      if (validRides.length === 0) return;

      const bounds: [number, number][] = [];

      validRides.forEach((ride) => {
        const isActive = ride.status === 'en_curso';
        const marker = L.circleMarker([ride.currentLat, ride.currentLng], {
          radius: isActive ? 10 : 7,
          color: '#0F172A',
          weight: 2,
          fillColor: isActive ? '#F59E0B' : '#64748B',
          fillOpacity: 0.95,
        });

        const safePopup = document.createElement('div');
        safePopup.style.fontSize = '12px';
        safePopup.style.lineHeight = '1.45';
        const title = document.createElement('strong');
        title.textContent = `${ride.driverPlate} · ${ride.ticketCode}`;
        safePopup.appendChild(title);
        safePopup.appendChild(document.createElement('br'));
        const driverLine = document.createElement('span');
        driverLine.textContent = `${ride.driverName} (${RIDE_STATUS_LABELS[ride.status]})`;
        safePopup.appendChild(driverLine);
        safePopup.appendChild(document.createElement('br'));
        const destLine = document.createElement('span');
        destLine.textContent = `Destino: ${ride.destinationLabel} · ${formatCOP(ride.fareAmount)}`;
        safePopup.appendChild(destLine);

        marker.bindPopup(safePopup);
        marker.addTo(layer);
        bounds.push([ride.currentLat, ride.currentLng]);
      });

      if (bounds.length === 1) {
        mapRef.current.setView(bounds[0], 14);
      } else {
        mapRef.current.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
      }
    }

    void updateMarkers();
  }, [rides]);

  return (
    <div
      ref={containerRef}
      className="h-[420px] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
      aria-label="Mapa de seguimiento de viajes TOLITECNO en tiempo real"
    />
  );
}
