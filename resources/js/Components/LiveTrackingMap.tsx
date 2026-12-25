import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export interface MapMarker {
    id: string | number;
    lat: number;
    lng: number;
    title: string;
    subtitle?: string;
    type: 'truck' | 'building' | 'company';
    isOnline?: boolean;
    /** Set when the position is old: greys the truck and shows this text (e.g. "3 jam yang lalu") beside it. */
    staleLabel?: string;
    status?: 'completed' | 'on_the_way' | 'scheduled' | 'failed' | 'missed' | 'none';
    popupHtml?: string;
}

interface Props {
    markers: MapMarker[];
    height?: string;
    className?: string;
    defaultCenter?: [number, number];
    defaultZoom?: number;
    focusCoordinate?: { lat: number; lng: number } | null;
}

// Override Leaflet's default local image paths with reliable web CDN assets
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
    iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

// Web-hosted CDN colored pin markers (pointhi/leaflet-color-markers via jsDelivr CDN)
const createCompanyIcon = (status: string = 'none') => {
    const colorMap: Record<string, string> = {
        completed: 'green',
        on_the_way: 'gold',
        scheduled: 'blue',
        failed: 'red',
        missed: 'red',
        none: 'grey',
    };
    const color = colorMap[status] || 'grey';

    return L.icon({
        iconUrl: `https://cdn.jsdelivr.net/gh/pointhi/leaflet-color-markers@master/img/marker-icon-2x-${color}.png`,
        shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
        iconSize: [25, 41],
        iconAnchor: [12, 41],
        popupAnchor: [1, -34],
        shadowSize: [41, 41],
    });
};

// Web-hosted icon for truck fleet (via jsDelivr web CDN)
const createTruckIcon = (isOnline: boolean = true, isStale: boolean = false) => {
    return L.divIcon({
        className: 'custom-map-icon',
        html: `
            <div style="position: relative; display: flex; align-items: center; justify-content: center;">
                ${isOnline ? '<span style="position: absolute; top: -3px; right: -3px; width: 12px; height: 12px; background-color: #10b981; border: 2px solid white; border-radius: 9999px;"></span>' : ''}
                <div style="width: 38px; height: 38px; border-radius: 9999px; background-color: ${isStale ? '#64748b' : '#059669'}; border: 2.5px solid white; box-shadow: 0 4px 10px rgba(0,0,0,0.3); display: flex; align-items: center; justify-content: center; padding: 7px;">
                    <img src="https://cdn.jsdelivr.net/npm/lucide-static@latest/icons/truck.svg" style="width: 22px; height: 22px; filter: brightness(0) invert(1);" alt="Truck" />
                </div>
            </div>
        `,
        iconSize: [38, 38],
        iconAnchor: [19, 19],
        popupAnchor: [0, -20],
    });
};

// Web-hosted icon for building destination (via jsDelivr web CDN)
const createBuildingIcon = () => {
    return L.divIcon({
        className: 'custom-map-icon',
        html: `
            <div style="width: 36px; height: 36px; border-radius: 9999px; background-color: #f59e0b; border: 2.5px solid white; box-shadow: 0 4px 10px rgba(0,0,0,0.3); display: flex; align-items: center; justify-content: center; padding: 7px;">
                <img src="https://cdn.jsdelivr.net/npm/lucide-static@latest/icons/building-2.svg" style="width: 20px; height: 20px; filter: brightness(0) invert(1);" alt="Building" />
            </div>
        `,
        iconSize: [36, 36],
        iconAnchor: [18, 18],
        popupAnchor: [0, -18],
    });
};

/** Move a marker smoothly. The transition is on only during the move, so it never lags behind map zooming. */
const glideTo = (marker: L.Marker, lat: number, lng: number) => {
    const from = marker.getLatLng();
    if (from.lat === lat && from.lng === lng) return;
    const el = marker.getElement();
    if (el && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        el.style.transition = 'transform 1.5s ease-in-out';
        setTimeout(() => { el.style.transition = ''; }, 1500);
    }
    marker.setLatLng([lat, lng]);
};

export default function LiveTrackingMap({
    markers,
    height = '320px',
    className = '',
    defaultCenter = [-8.1724, 113.6995], // default center Jember
    defaultZoom = 13,
    focusCoordinate,
}: Props) {
    const mapRef = useRef<HTMLDivElement | null>(null);
    const mapInstance = useRef<L.Map | null>(null);
    const layerGroup = useRef<L.LayerGroup | null>(null);
    const drawn = useRef(new Map<string, { marker: L.Marker; iconKey: string }>());
    const fittedIds = useRef('');

    useEffect(() => {
        if (!mapInstance.current || !focusCoordinate) return;
        mapInstance.current.setView([focusCoordinate.lat, focusCoordinate.lng], 16, { animate: true });
    }, [focusCoordinate]);

    useEffect(() => {
        if (!mapRef.current || mapInstance.current) return;

        const map = L.map(mapRef.current).setView(defaultCenter, defaultZoom);

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '&copy; OpenStreetMap contributors',
        }).addTo(map);

        const markersLayer = L.layerGroup().addTo(map);
        layerGroup.current = markersLayer;
        mapInstance.current = map;

        return () => {
            map.remove();
            mapInstance.current = null;
            drawn.current.clear();
            fittedIds.current = '';
        };
    }, []);

    useEffect(() => {
        if (!mapInstance.current || !layerGroup.current) return;

        const group = layerGroup.current;
        const validMarkers = markers.filter((m) => typeof m.lat === 'number' && typeof m.lng === 'number');
        const ids = new Set(validMarkers.map((m) => String(m.id)));

        drawn.current.forEach(({ marker }, id) => {
            if (ids.has(id)) return;
            group.removeLayer(marker);
            drawn.current.delete(id);
        });

        // Markers are kept between refreshes, so a truck glides to its new position and an open popup stays open.
        validMarkers.forEach((m) => {
            const id = String(m.id);
            const iconKey = [m.type, m.status, m.isOnline, !!m.staleLabel].join('|');
            const buildIcon = () =>
                m.type === 'truck' ? createTruckIcon(m.isOnline, !!m.staleLabel) : m.type === 'company' ? createCompanyIcon(m.status) : createBuildingIcon();
            const popupContent = m.popupHtml || `
                <div class="text-xs p-1">
                    <div class="font-bold text-slate-800">${m.title}</div>
                    ${m.subtitle ? `<div class="text-slate-500 mt-0.5">${m.subtitle}</div>` : ''}
                </div>
            `;

            const existing = drawn.current.get(id);
            const marker = existing?.marker ?? L.marker([m.lat, m.lng], { icon: buildIcon() }).bindPopup(popupContent, { maxWidth: 320, minWidth: 220 });
            if (existing) {
                if (existing.iconKey !== iconKey) marker.setIcon(buildIcon());
                marker.setPopupContent(popupContent);
                glideTo(marker, m.lat, m.lng);
            } else {
                group.addLayer(marker);
            }
            drawn.current.set(id, { marker, iconKey });

            marker.unbindTooltip();
            if (m.staleLabel) marker.bindTooltip(document.createTextNode(m.staleLabel) as any, { permanent: true, direction: 'right', offset: [18, 0] });
        });

        // Frame everything only when the set of markers changes, never on a plain position update: it would undo the user's zoom.
        const idKey = [...ids].sort().join(',');
        if (validMarkers.length === 0 || idKey === fittedIds.current) return;
        fittedIds.current = idKey;
        if (validMarkers.length === 1) {
            mapInstance.current.setView([validMarkers[0].lat, validMarkers[0].lng], 15);
        } else {
            mapInstance.current.fitBounds(L.latLngBounds(validMarkers.map((m) => [m.lat, m.lng])), { padding: [40, 40], maxZoom: 16 });
        }
    }, [markers]);

    return (
        <div
            ref={mapRef}
            style={{ height }}
            className={`w-full rounded-2xl overflow-hidden border border-slate-200 shadow-inner z-0 ${className}`}
        />
    );
}
