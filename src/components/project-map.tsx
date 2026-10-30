import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

export interface MapProject {
  id?: string;
  name: string;
  weeks?: number;
  location?: string;
  lat: number;
  lng: number;
  sections?: number;
  model?: string;
  steelProvider?: string;
  active?: boolean;
  info?: string;
}

interface ProjectMapProps {
  projects: MapProject[];
  manufacturers?: any[];
  height?: string;
}

export function ProjectMap({ projects, height = "420px" }: ProjectMapProps) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<import("leaflet").Map | null>(null);

  useEffect(() => {
    // Dynamic import of Leaflet to avoid SSR issues with TanStack Start
    const initMap = async () => {
      const L = (await import("leaflet")).default;

      if (!mapRef.current || mapInstanceRef.current) return;

      // Initialize the map centered at a world view
      const map = L.map(mapRef.current, {
        center: [20, 10],
        zoom: 2,
        zoomControl: true,
        scrollWheelZoom: true,
        doubleClickZoom: true,
        dragging: true,
        minZoom: 1,
        maxZoom: 12,
      });

      mapInstanceRef.current = map;

      // OpenStreetMap tile layer
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19,
      }).addTo(map);

      // Render each project marker
      projects.forEach((proj) => {
        const isDelayed = (proj.weeks ?? 35) < 32;
        const color = isDelayed ? "#ef4444" : "#22c55e";
        const shadowColor = isDelayed
          ? "rgba(239,68,68,0.6)"
          : "rgba(34,197,94,0.6)";
        const statusLabel = isDelayed ? "⚠️ Demorado" : "✅ En Tiempo";
        const badgeBg = isDelayed
          ? "rgba(239,68,68,0.15)"
          : "rgba(34,197,94,0.15)";
        const badgeColor = isDelayed ? "#f87171" : "#4ade80";

        // Custom pulsing SVG div icon
        const icon = L.divIcon({
          className: "",
          html: `
            <div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
              <div style="
                position:absolute;
                width:28px;height:28px;border-radius:50%;
                background:${color};
                opacity:0.25;
                animation:leaflet-ping 2s cubic-bezier(0.4,0,0.6,1) infinite;
              "></div>
              <div style="
                width:14px;height:14px;border-radius:50%;
                background:${color};
                box-shadow:0 0 0 3px rgba(0,0,0,0.7),0 0 12px ${shadowColor};
                border:2px solid rgba(0,0,0,0.6);
              "></div>
            </div>
            <style>
              @keyframes leaflet-ping {
                0%,100%{transform:scale(1);opacity:0.25;}
                50%{transform:scale(1.5);opacity:0;}
              }
            </style>
          `,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
          popupAnchor: [0, -18],
        });

        const popup = L.popup({
          maxWidth: 280,
          minWidth: 260,
          className: "",
        }).setContent(`
          <div style="padding:16px;font-family:-apple-system,sans-serif;min-width:240px;">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
              <span style="font-size:13px;font-weight:700;color:white;line-height:1.3;max-width:160px;">${proj.name}</span>
              <span style="
                font-size:10px;font-weight:600;padding:3px 8px;border-radius:20px;
                background:${badgeBg};color:${badgeColor};
                border:1px solid ${badgeColor}30;white-space:nowrap;
              ">${proj.weeks} sem</span>
            </div>
            <div style="color:${badgeColor};font-size:11px;font-weight:600;margin-bottom:10px;">${statusLabel}</div>
            <div style="border-top:1px solid rgba(255,255,255,0.08);padding-top:10px;display:flex;flex-direction:column;gap:6px;">
              <div style="display:flex;justify-content:space-between;font-size:11px;">
                <span style="color:rgba(255,255,255,0.5);">📍 Ubicación</span>
                <span style="color:rgba(255,255,255,0.88);font-weight:500;">${proj.location}</span>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:11px;">
                <span style="color:rgba(255,255,255,0.5);">📐 Modelo Torre</span>
                <span style="color:rgba(255,255,255,0.88);font-weight:500;">${proj.model}</span>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:11px;">
                <span style="color:rgba(255,255,255,0.5);">🏭 Secciones</span>
                <span style="color:rgba(255,255,255,0.88);font-weight:500;">${proj.sections} tramos</span>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:11px;">
                <span style="color:rgba(255,255,255,0.5);">⛓ Acero Proveedor</span>
                <span style="color:rgba(255,255,255,0.88);font-weight:500;">${proj.steelProvider}</span>
              </div>
            </div>
          </div>
        `);

        L.marker([proj.lat, proj.lng], { icon }).addTo(map).bindPopup(popup);
      });
    };

    initMap();

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // Update markers if projects change
  useEffect(() => {
    // Re-init would be needed for project updates — here we rely on stable data
  }, [projects]);

  return (
    <div
      ref={mapRef}
      style={{ height, width: "100%", borderRadius: "0 0 12px 12px" }}
      className="overflow-hidden"
    />
  );
}
