// src/app/page.tsx
"use client";

import dynamic from "next/dynamic";

const ProductionCustomMap = dynamic(
  () => import("@/components/osm/ProductionCustomMap"),
  { ssr: false }
);

export default function HomePage() {
  return (
    <ProductionCustomMap
      geoJsonUrl="/api/osm/map-data"
      defaultCenter={[3.9011, 73.4682]}
      defaultZoom={16}
      syncUrlQuery={true}
    />
  );
}