// src/app/dev/map/page.tsx
"use client";

import dynamic from "next/dynamic";

const DevMapEditor = dynamic(() => import("@/components/osm/DevMapEditor"), {
  ssr: false,
});

export default function DevMapPage() {
  return (
    <DevMapEditor
      geoJsonUrl="/api/osm/map-data"
      defaultCenter={[3.9011, 73.4682]}
      defaultZoom={16}
    />
  );
}