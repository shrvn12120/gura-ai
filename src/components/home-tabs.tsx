"use client";

import React, { useState, useCallback } from "react";
import dynamic from "next/dynamic";
import { MessageSquare, Map as MapIcon } from "lucide-react";

import ChatV5 from "./chat-v5";
import type { Notice } from "./notice-carousel";
import type { TravelMode } from "./osm/ProductionCustomMap";

const ProductionCustomMap = dynamic(
  () => import("@/components/osm/ProductionCustomMap"),
  { ssr: false },
);

interface HomeTabsProps {
  notices: Notice[];
}

type ActiveTab = "chat" | "map";

interface MapTarget {
  place?: string | { lat: number; lng: number; label?: string };
  destination?: string | { lat: number; lng: number; label?: string };
  mode?: TravelMode;
  key: number;
}

function parseCoordinateOrQuery(
  raw: string,
  label?: string,
): string | { lat: number; lng: number; label?: string } {
  const coordMatch = raw
    .trim()
    .match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (coordMatch) {
    const lat = parseFloat(coordMatch[1]);
    const lng = parseFloat(coordMatch[2]);
    if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
      return { lat, lng, label: label || undefined };
    }
  }
  return raw;
}

export default function HomeTabs({ notices }: HomeTabsProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>("chat");
  const [mapTarget, setMapTarget] = useState<MapTarget>({ key: 0 });

  const handleMapLinkClick = useCallback((href: string) => {
    try {
      const url = new URL(href, window.location.origin);
      const q = url.searchParams.get("q") || url.searchParams.get("place");
      const to =
        url.searchParams.get("to") || url.searchParams.get("destination");
      const label = url.searchParams.get("label")?.trim() || undefined;
      const rawMode = url.searchParams.get("mode") as TravelMode | null;
      const mode =
        rawMode && ["walking", "cycling", "driving"].includes(rawMode)
          ? rawMode
          : undefined;

      setMapTarget({
        place: q ? parseCoordinateOrQuery(q, label) : undefined,
        destination: to ? parseCoordinateOrQuery(to, label) : undefined,
        mode,
        key: Date.now(),
      });
      setActiveTab("map");
    } catch {
      setActiveTab("map");
    }
  }, []);

  return (
    <div className="flex flex-col h-dvh w-full bg-white dark:bg-zinc-950 overflow-hidden">
      {/* TAB CONTENT */}
      <div className="flex-1 min-h-0 relative overflow-hidden">
        {activeTab === "chat" ? (
          <ChatV5
            notices={notices}
            onMapLinkClick={handleMapLinkClick}
            className="h-full"
          />
        ) : (
          <div className="h-full w-full">
            <ProductionCustomMap
              key={mapTarget.key}
              geoJsonUrl="/api/osm/map-data"
              defaultCenter={[3.9011, 73.4682]}
              defaultZoom={16}
              syncUrlQuery={false}
              initialPlace={mapTarget.place}
              initialDestination={mapTarget.destination}
              initialMode={mapTarget.mode}
              className="h-full"
            />
          </div>
        )}
      </div>

      {/* BOTTOM TAB BAR */}
      <nav
        aria-label="Primary view switcher"
        className="shrink-0 relative z-[1200] flex items-center justify-center border-t border-zinc-200/70 bg-white/95 px-4 py-2 backdrop-blur-xl dark:border-zinc-800/70 dark:bg-zinc-950/95"
      >
        <div className="inline-flex items-center rounded-xl bg-zinc-100 p-1 dark:bg-zinc-900 border border-zinc-200/60 dark:border-zinc-800/80">
          <button
            type="button"
            onClick={() => setActiveTab("chat")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-medium transition-all ${
              activeTab === "chat"
                ? "bg-white text-zinc-900 shadow-2xs dark:bg-zinc-800 dark:text-zinc-100"
                : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Chat</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("map")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-medium transition-all ${
              activeTab === "map"
                ? "bg-white text-zinc-900 shadow-2xs dark:bg-zinc-800 dark:text-zinc-100"
                : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" />
            <span>Map</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
