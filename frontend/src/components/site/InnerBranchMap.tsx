"use client";

import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useMemo } from "react";
import type { Branch } from "@/lib/types";
import { googleDirectionsUrl } from "@/lib/utils";

const pinIcon = L.divIcon({
  className: "",
  html: `<div style="
      width: 30px; height: 30px; border-radius: 9999px 9999px 9999px 2px;
      background: #a16207; border: 2px solid #ffffff; transform: rotate(45deg);
      box-shadow: 0 6px 14px rgba(28,25,23,0.35);
      display:flex; align-items:center; justify-content:center;
    "></div>`,
  iconSize: [30, 30],
  iconAnchor: [15, 28],
  popupAnchor: [0, -26],
});

function FitBounds({ branches }: { branches: Branch[] }) {
  const map = useMap();
  useEffect(() => {
    const points = branches
      .filter((b) => b.latitude != null && b.longitude != null)
      .map((b) => [b.latitude as number, b.longitude as number]) as [number, number][];
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], 14);
    } else {
      map.fitBounds(points, { padding: [48, 48] });
    }
  }, [branches, map]);
  return null;
}

export default function InnerBranchMap({ branches }: { branches: Branch[] }) {
  const located = useMemo(
    () => branches.filter((b) => b.latitude != null && b.longitude != null),
    [branches]
  );

  const center: [number, number] =
    located.length > 0
      ? [located[0].latitude as number, located[0].longitude as number]
      : [51.5577, 0.0768];

  return (
    <MapContainer
      center={center}
      zoom={12}
      scrollWheelZoom={false}
      attributionControl={false}
      className="h-full w-full"
    >
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <div className="pointer-events-none absolute bottom-1.5 right-1.5 z-[1000] rounded-full bg-ink/70 px-2.5 py-1 text-[10px] tracking-wide text-cream/70 backdrop-blur-sm">
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noopener noreferrer"
          className="pointer-events-auto hover:text-gold"
        >
          &copy; OpenStreetMap
        </a>
      </div>
      <FitBounds branches={located} />
      {located.map((b) => (
        <Marker
          key={b.id}
          position={[b.latitude as number, b.longitude as number]}
          icon={pinIcon}
          eventHandlers={{
            click: () => {
              window.open(
                googleDirectionsUrl(b.latitude as number, b.longitude as number),
                "_blank",
                "noopener,noreferrer"
              );
            },
          }}
        >
          <Popup>
            <div className="min-w-[180px] font-sans">
              <p className="font-semibold text-ink">{b.name}</p>
              <p className="text-sm text-ink-soft">
                {b.address_line1}
                {b.address_line2 ? `, ${b.address_line2}` : ""}, {b.city}{" "}
                {b.postcode}
              </p>
              {b.phone && <p className="text-sm text-ink-soft">{b.phone}</p>}
              <a
                href={googleDirectionsUrl(b.latitude as number, b.longitude as number)}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-block text-xs font-semibold uppercase tracking-wide text-gold"
              >
                Get directions &rarr;
              </a>
            </div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
