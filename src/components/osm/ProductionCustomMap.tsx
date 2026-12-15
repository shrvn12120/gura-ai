"use client";

import React, {
  useEffect,
  useRef,
  useState,
  useCallback,
  useImperativeHandle,
  forwardRef,
} from "react";
import L from "leaflet";
import {
  Navigation,
  Search,
  LocateFixed,
  MapPin,
  Car,
  Footprints,
  Bike,
  X,
  CornerUpRight,
  Compass,
  Flag,
  ArrowUpDown,
} from "lucide-react";

export type TravelMode = "walking" | "cycling" | "driving";

export interface RouteEndpoint {
  lat: number;
  lng: number;
  label: string;
}

export interface ProductionCustomMapHandle {
  navigateTo: (
    destinationQuery: string | { lat: number; lng: number; label?: string },
    originQuery?: string | { lat: number; lng: number; label?: string },
    mode?: TravelMode,
  ) => boolean;
  focusPlace: (
    query: string | { lat: number; lng: number; label?: string },
  ) => boolean;
  clearRoute: () => void;
}

interface ProductionCustomMapProps {
  geoJsonUrl?: string;
  geoJsonData?: GeoJSON.FeatureCollection;
  defaultCenter?: [number, number];
  defaultZoom?: number;
  /** Enable reading ?to=...&from=...&mode=...&q=... from window.location.search */
  syncUrlQuery?: boolean;
  /** Optional programmatic initial route or focus queries */
  initialOrigin?: string | { lat: number; lng: number; label?: string };
  initialDestination?: string | { lat: number; lng: number; label?: string };
  initialPlace?: string | { lat: number; lng: number; label?: string };
  initialMode?: TravelMode;
}

interface CustomRouteStep {
  instruction: string;
  distance: number;
  streetName: string;
}

interface CustomRouteResult {
  streetCoordinates: [number, number][];
  originSnap: [number, number];
  destinationSnap: [number, number];
  distanceMeters: number;
  durationSeconds: number;
  steps: CustomRouteStep[];
}

interface SelectedPinInfo {
  name: string;
  category: string;
  description?: string;
  lat: number;
  lng: number;
}

interface SearchMatch {
  id: string;
  name: string;
  category: string;
  description?: string;
  lat: number;
  lng: number;
}

function haversineMeters(a: [number, number], b: [number, number]): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function projectPointOnSegment(
  p: [number, number],
  a: [number, number],
  b: [number, number],
): { point: [number, number]; t: number; dist: number } {
  const cosLat = Math.cos(((a[0] + b[0]) * 0.5 * Math.PI) / 180);
  const ax = a[1] * cosLat;
  const ay = a[0];
  const bx = b[1] * cosLat;
  const by = b[0];
  const px = p[1] * cosLat;
  const py = p[0];

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;

  let t = 0;
  if (lenSq > 0) {
    t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
  }

  const proj: [number, number] = [
    a[0] + t * (b[0] - a[0]),
    a[1] + t * (b[1] - a[1]),
  ];
  return { point: proj, t, dist: haversineMeters(p, proj) };
}

function segmentIntersection(
  a: [number, number],
  b: [number, number],
  c: [number, number],
  d: [number, number],
): { point: [number, number]; t: number; u: number } | null {
  const rLat = b[0] - a[0];
  const rLng = b[1] - a[1];
  const sLat = d[0] - c[0];
  const sLng = d[1] - c[1];

  const denom = rLng * sLat - rLat * sLng;
  if (Math.abs(denom) < 1e-12) return null;

  const qmpLat = c[0] - a[0];
  const qmpLng = c[1] - a[1];

  const t = (qmpLng * sLat - qmpLat * sLng) / denom;
  const u = (qmpLng * rLat - qmpLat * rLng) / denom;

  if (t > 0.01 && t < 0.99 && u > 0.01 && u < 0.99) {
    return {
      point: [a[0] + t * rLat, a[1] + t * rLng],
      t,
      u,
    };
  }
  return null;
}

function bearingDeg(a: [number, number], b: [number, number]): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLng = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function computeCustomRoute(
  geoJson: GeoJSON.FeatureCollection,
  origin: { lat: number; lng: number },
  destination: { lat: number; lng: number },
  mode: TravelMode = "walking",
): CustomRouteResult | null {
  const streetFeatures = geoJson.features.filter(
    (f) =>
      f.properties?.category === "street" && f.geometry.type === "LineString",
  );
  if (streetFeatures.length === 0) return null;

  const nodeAnchors: [number, number][] = [];
  const snapToAnchor = (
    pt: [number, number],
    toleranceMeters = 6,
  ): [number, number] => {
    for (const anchor of nodeAnchors) {
      if (haversineMeters(pt, anchor) <= toleranceMeters) {
        return anchor;
      }
    }
    nodeAnchors.push(pt);
    return pt;
  };

  interface RawSeg {
    a: [number, number];
    b: [number, number];
    name: string;
  }

  const rawSegments: RawSeg[] = [];
  for (const feat of streetFeatures) {
    const coords = (feat.geometry as GeoJSON.LineString).coordinates.map(
      ([lng, lat]) => snapToAnchor([lat, lng]),
    );
    const name = feat.properties?.name || "Road";
    for (let i = 0; i < coords.length - 1; i++) {
      if (haversineMeters(coords[i], coords[i + 1]) > 0.2) {
        rawSegments.push({ a: coords[i], b: coords[i + 1], name });
      }
    }
  }

  if (rawSegments.length === 0) return null;

  const splitPointsPerSeg: [number, number][][] = rawSegments.map(() => []);

  for (let i = 0; i < rawSegments.length; i++) {
    const segA = rawSegments[i];
    for (const anchor of nodeAnchors) {
      const proj = projectPointOnSegment(anchor, segA.a, segA.b);
      if (proj.t > 0.01 && proj.t < 0.99 && proj.dist <= 6) {
        splitPointsPerSeg[i].push(anchor);
      }
    }
    for (let j = i + 1; j < rawSegments.length; j++) {
      const segB = rawSegments[j];
      const hit = segmentIntersection(segA.a, segA.b, segB.a, segB.b);
      if (hit) {
        const shared = snapToAnchor(hit.point, 4);
        splitPointsPerSeg[i].push(shared);
        splitPointsPerSeg[j].push(shared);
      }
    }
  }

  const originPt: [number, number] = [origin.lat, origin.lng];
  const destPt: [number, number] = [destination.lat, destination.lng];

  let bestOrigin = { segIdx: -1, point: originPt, dist: Infinity };
  let bestDest = { segIdx: -1, point: destPt, dist: Infinity };

  rawSegments.forEach((seg, idx) => {
    const pO = projectPointOnSegment(originPt, seg.a, seg.b);
    if (pO.dist < bestOrigin.dist) {
      bestOrigin = { segIdx: idx, point: pO.point, dist: pO.dist };
    }
    const pD = projectPointOnSegment(destPt, seg.a, seg.b);
    if (pD.dist < bestDest.dist) {
      bestDest = { segIdx: idx, point: pD.point, dist: pD.dist };
    }
  });

  if (bestOrigin.segIdx === -1 || bestDest.segIdx === -1) return null;

  const originSnap = snapToAnchor(bestOrigin.point, 2);
  const destinationSnap = snapToAnchor(bestDest.point, 2);

  splitPointsPerSeg[bestOrigin.segIdx].push(originSnap);
  splitPointsPerSeg[bestDest.segIdx].push(destinationSnap);

  const nodes = new Map<string, [number, number]>();
  const adj = new Map<string, { to: string; weight: number; name: string }[]>();
  const keyOf = (c: [number, number]) =>
    `${c[0].toFixed(6)},${c[1].toFixed(6)}`;

  rawSegments.forEach((seg, idx) => {
    const extras = splitPointsPerSeg[idx];
    const ordered: [number, number][] = [seg.a, ...extras, seg.b]
      .map((pt) => ({
        pt,
        t: projectPointOnSegment(pt, seg.a, seg.b).t,
      }))
      .sort((x, y) => x.t - y.t)
      .map((item) => item.pt);

    for (let i = 0; i < ordered.length - 1; i++) {
      const p1 = ordered[i];
      const p2 = ordered[i + 1];
      const u = keyOf(p1);
      const v = keyOf(p2);
      if (u === v) continue;

      nodes.set(u, p1);
      nodes.set(v, p2);
      const w = haversineMeters(p1, p2);
      if (!adj.has(u)) adj.set(u, []);
      if (!adj.has(v)) adj.set(v, []);
      adj.get(u)!.push({ to: v, weight: w, name: seg.name });
      adj.get(v)!.push({ to: u, weight: w, name: seg.name });
    }
  });

  const startKey = keyOf(originSnap);
  const endKey = keyOf(destinationSnap);
  if (!nodes.has(startKey) || !nodes.has(endKey)) return null;

  const dist = new Map<string, number>();
  const prev = new Map<string, { from: string; name: string }>();
  const unvisited = new Set<string>(nodes.keys());
  nodes.forEach((_, k) => dist.set(k, Infinity));
  dist.set(startKey, 0);

  while (unvisited.size > 0) {
    let curr: string | null = null;
    let smallest = Infinity;
    unvisited.forEach((k) => {
      const d = dist.get(k)!;
      if (d < smallest) {
        smallest = d;
        curr = k;
      }
    });
    if (!curr || curr === endKey || smallest === Infinity) break;
    unvisited.delete(curr);

    for (const edge of adj.get(curr) || []) {
      if (!unvisited.has(edge.to)) continue;
      const alt = smallest + edge.weight;
      if (alt < dist.get(edge.to)!) {
        dist.set(edge.to, alt);
        prev.set(edge.to, { from: curr, name: edge.name });
      }
    }
  }

  if (!prev.has(endKey) && startKey !== endKey) return null;

  const pathKeys: string[] = [];
  const edgeNames: string[] = [];
  let trace: string | undefined = endKey;
  while (trace) {
    pathKeys.unshift(trace);
    const p = prev.get(trace);
    if (p) {
      edgeNames.unshift(p.name);
      trace = p.from;
    } else {
      trace = undefined;
    }
  }

  const streetCoords: [number, number][] = pathKeys.map((k) => nodes.get(k)!);

  let streetMeters = 0;
  for (let i = 0; i < streetCoords.length - 1; i++) {
    streetMeters += haversineMeters(streetCoords[i], streetCoords[i + 1]);
  }
  const connectorMeters =
    haversineMeters(originPt, originSnap) +
    haversineMeters(destinationSnap, destPt);
  const totalMeters = streetMeters + connectorMeters;

  const steps: CustomRouteStep[] = [];
  if (pathKeys.length >= 2) {
    let currentRoad = edgeNames[0] || "Road";
    let segmentDist = 0;

    for (let i = 0; i < pathKeys.length - 1; i++) {
      const pA = nodes.get(pathKeys[i])!;
      const pB = nodes.get(pathKeys[i + 1])!;
      const d = haversineMeters(pA, pB);
      const road = edgeNames[i] || "Road";

      if (i === 0) {
        segmentDist = d;
        currentRoad = road;
      } else if (road === currentRoad) {
        segmentDist += d;
      } else {
        const pPrev = nodes.get(pathKeys[i - 1])!;
        const turnAngle =
          ((bearingDeg(pA, pB) - bearingDeg(pPrev, pA) + 540) % 360) - 180;
        const turnDir =
          turnAngle > 35
            ? "Turn right"
            : turnAngle < -35
              ? "Turn left"
              : "Continue";

        steps.push({
          instruction:
            steps.length === 0
              ? `Head along ${currentRoad}`
              : `${turnDir} onto ${road}`,
          distance: Math.round(segmentDist),
          streetName: currentRoad,
        });
        currentRoad = road;
        segmentDist = d;
      }
    }

    steps.push({
      instruction:
        steps.length === 0
          ? `Head along ${currentRoad}`
          : `Continue on ${currentRoad}`,
      distance: Math.round(segmentDist),
      streetName: currentRoad,
    });
  }

  steps.push({
    instruction: "Arrive at destination",
    distance: 0,
    streetName: "",
  });

  const speedMps = mode === "driving" ? 8.3 : mode === "cycling" ? 4.2 : 1.4;
  return {
    streetCoordinates: streetCoords,
    originSnap,
    destinationSnap,
    distanceMeters: Math.round(totalMeters),
    durationSeconds: Math.round(totalMeters / speedMps),
    steps,
  };
}

function getPlaceBadgeColor(name: string): string {
  const n = name.toLowerCase();
  if (n.includes("mosque") || n.includes("masjid")) return "#059669";
  if (n.includes("health") || n.includes("clinic") || n.includes("pharmacy"))
    return "#dc2626";
  if (n.includes("school") || n.includes("council") || n.includes("police"))
    return "#2563eb";
  if (
    n.includes("beach") ||
    n.includes("harbour") ||
    n.includes("harbor") ||
    n.includes("jetty")
  )
    return "#0284c7";
  if (
    n.includes("cafe") ||
    n.includes("restaurant") ||
    n.includes("hotel") ||
    n.includes("cottage") ||
    n.includes("home")
  )
    return "#d97706";
  return "#e11d48";
}

function createPinDropIcon(color = "#e11d48"): L.DivIcon {
  return L.divIcon({
    className: "custom-pindrop-icon",
    html: `<div style="position:relative;width:28px;height:36px;display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 3px 5px rgba(15,23,42,0.35));">
      <svg width="28" height="36" viewBox="0 0 28 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M14 0C6.268 0 0 6.268 0 14C0 24.5 14 36 14 36C14 36 28 24.5 28 14C28 6.268 21.732 0 14 0Z" fill="${color}"/>
        <circle cx="14" cy="13" r="5.5" fill="#ffffff"/>
      </svg>
    </div>`,
    iconSize: [28, 36],
    iconAnchor: [14, 36],
    popupAnchor: [0, -34],
  });
}

function createInlineStreetLabel(
  map: L.Map,
  latlngs: L.LatLng[],
  streetName: string,
): L.Marker | null {
  if (latlngs.length < 2) return null;

  let bestIdx = 0;
  let maxDist = -1;
  for (let i = 0; i < latlngs.length - 1; i++) {
    const d = latlngs[i].distanceTo(latlngs[i + 1]);
    if (d > maxDist) {
      maxDist = d;
      bestIdx = i;
    }
  }

  if (maxDist < 35) return null;

  const p1 = map.latLngToLayerPoint(latlngs[bestIdx]);
  const p2 = map.latLngToLayerPoint(latlngs[bestIdx + 1]);
  const midLatLng = L.latLng(
    (latlngs[bestIdx].lat + latlngs[bestIdx + 1].lat) / 2,
    (latlngs[bestIdx].lng + latlngs[bestIdx + 1].lng) / 2,
  );

  let angle = (Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180) / Math.PI;
  if (angle > 90) angle -= 180;
  if (angle < -90) angle += 180;

  const icon = L.divIcon({
    className: "inline-street-label-wrapper",
    html: `<span style="position:absolute;top:0;left:0;white-space:nowrap;font-size:10.5px;font-weight:700;letter-spacing:0.04em;color:#475569;text-shadow:-1.5px -1.5px 0 #ffffff,1.5px -1.5px 0 #ffffff,-1.5px 1.5px 0 #ffffff,1.5px 1.5px 0 #ffffff,0 0 4px #ffffff;user-select:none;transform:translate(-50%,-50%) rotate(${angle.toFixed(
      1,
    )}deg);">${streetName}</span>`,
    iconSize: [0, 0],
  });

  return L.marker(midLatLng, {
    icon,
    interactive: false,
    keyboard: false,
  });
}

function isGenericLabel(name: string): boolean {
  const clean = name.trim();
  if (!clean) return true;
  if (
    /^(building|block|street|road|road\s*\d+|new\s+(street|building|land|place)|unnamed)/i.test(
      clean,
    )
  ) {
    return true;
  }
  return false;
}

function queryFeatures(
  geoJson: GeoJSON.FeatureCollection | null,
  q: string,
  limit = 8,
): SearchMatch[] {
  if (!q.trim() || !geoJson) return [];
  const lower = q.trim().toLowerCase();

  const scored: { match: SearchMatch; score: number }[] = [];

  geoJson.features.forEach((f, i) => {
    const name = (f.properties?.name || "").trim();
    if (isGenericLabel(name)) return;
    const nameLower = name.toLowerCase();
    const descLower = (f.properties?.description || "").toLowerCase();

    let score = 0;
    if (nameLower === lower) score = 100;
    else if (nameLower.startsWith(lower)) score = 80;
    else if (nameLower.includes(lower)) score = 60;
    else if (descLower.includes(lower)) score = 30;

    if (score === 0) return;

    const category = f.properties?.category || "place";
    if (category === "place") score += 10;
    else if (category === "building") score += 5;

    const center = L.geoJSON(f).getBounds().getCenter();
    scored.push({
      score,
      match: {
        id: f.properties?.id || `res-${i}`,
        name,
        category,
        description: f.properties?.description || "",
        lat: center.lat,
        lng: center.lng,
      },
    });
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.match);
}

function resolveEndpointQuery(
  geoJson: GeoJSON.FeatureCollection | null,
  input: string | { lat: number; lng: number; label?: string },
): (RouteEndpoint & { category?: string; description?: string }) | null {
  if (typeof input === "object" && input !== null) {
    return {
      lat: input.lat,
      lng: input.lng,
      label: input.label || `${input.lat.toFixed(5)}, ${input.lng.toFixed(5)}`,
    };
  }

  const trimmed = input.trim();
  if (!trimmed) return null;

  // Support "lat,lng" coordinate queries (e.g. "3.9012, 73.4685")
  const coordMatch = trimmed.match(
    /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/,
  );
  if (coordMatch) {
    const lat = parseFloat(coordMatch[1]);
    const lng = parseFloat(coordMatch[2]);
    if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
      return {
        lat,
        lng,
        label: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      };
    }
  }

  // Match against GeoJSON features by name/description
  const matches = queryFeatures(geoJson, trimmed, 1);
  if (matches.length > 0) {
    const best = matches[0];
    return {
      lat: best.lat,
      lng: best.lng,
      label: best.name,
      category: best.category,
      description: best.description,
    };
  }

  return null;
}

const ProductionCustomMap = forwardRef<
  ProductionCustomMapHandle,
  ProductionCustomMapProps
>(function ProductionCustomMap(
  {
    geoJsonUrl = "/api/custom-map",
    geoJsonData,
    defaultCenter = [3.9011, 73.4682],
    defaultZoom = 16,
    syncUrlQuery = true,
    initialOrigin,
    initialDestination,
    initialPlace,
    initialMode,
  },
  ref,
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const geoLayerRef = useRef<L.LayerGroup | null>(null);
  const streetLabelGroupRef = useRef<L.LayerGroup | null>(null);
  const placeLabelGroupRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const userLayerRef = useRef<L.LayerGroup | null>(null);
  const droppedPinRef = useRef<L.Marker | null>(null);
  const hasAppliedInitialQueryRef = useRef(false);

  const [resolvedGeoJson, setResolvedGeoJson] =
    useState<GeoJSON.FeatureCollection | null>(geoJsonData ?? null);

  const [selectedPin, setSelectedPin] = useState<SelectedPinInfo | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchMatch[]>([]);

  const [showDirections, setShowDirections] = useState(false);
  const [origin, setOrigin] = useState<RouteEndpoint | null>(null);
  const [destination, setDestination] = useState<RouteEndpoint | null>(null);

  // Searchable text inputs inside the Directions drawer
  const [originQuery, setOriginQuery] = useState("");
  const [destinationQuery, setDestinationQuery] = useState("");
  const [activeField, setActiveField] = useState<
    "none" | "origin" | "destination"
  >("none");
  const [fieldSuggestions, setFieldSuggestions] = useState<SearchMatch[]>([]);

  const [pickMode, setPickMode] = useState<"none" | "origin" | "destination">(
    "none",
  );
  const [travelMode, setTravelMode] = useState<TravelMode>(
    initialMode || "walking",
  );
  const [routeResult, setRouteResult] = useState<CustomRouteResult | null>(
    null,
  );
  const [routeError, setRouteError] = useState<string | null>(null);

  const placeInspectionPin = useCallback((info: SelectedPinInfo) => {
    const map = mapRef.current;
    if (!map) return;

    if (droppedPinRef.current) {
      droppedPinRef.current.remove();
    }

    const pinColor =
      info.category === "place"
        ? getPlaceBadgeColor(info.name)
        : info.category === "street"
          ? "#0284c7"
          : info.category === "building"
            ? "#4f46e5"
            : "#e11d48";

    const marker = L.marker([info.lat, info.lng], {
      icon: createPinDropIcon(pinColor),
      zIndexOffset: 1000,
    }).addTo(map);

    droppedPinRef.current = marker;
    setSelectedPin(info);
  }, []);

  const clearInspectionPin = useCallback(() => {
    if (droppedPinRef.current) {
      droppedPinRef.current.remove();
      droppedPinRef.current = null;
    }
    setSelectedPin(null);
  }, []);

  const setOriginWithLabel = useCallback((ep: RouteEndpoint | null) => {
    setOrigin(ep);
    setOriginQuery(ep ? ep.label : "");
  }, []);

  const setDestinationWithLabel = useCallback((ep: RouteEndpoint | null) => {
    setDestination(ep);
    setDestinationQuery(ep ? ep.label : "");
  }, []);

  const useCurrentGpsAsOrigin = useCallback(() => {
    const map = mapRef.current;
    const userGroup = userLayerRef.current;
    if (!("geolocation" in navigator)) return;

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        if (map && userGroup) {
          userGroup.clearLayers();
          L.circleMarker([latitude, longitude], {
            radius: 8,
            color: "#ffffff",
            weight: 3,
            fillColor: "#2563eb",
            fillOpacity: 1,
          })
            .bindPopup("You are here")
            .addTo(userGroup);
        }
        setOriginWithLabel({
          lat: latitude,
          lng: longitude,
          label: "My Location",
        });
      },
      () => {},
    );
  }, [setOriginWithLabel]);

  // Programmatic navigation & place focus method (used by URL query, props, and ref)
  const triggerNavigationQuery = useCallback(
    (
      destInput: string | { lat: number; lng: number; label?: string },
      origInput?: string | { lat: number; lng: number; label?: string },
      mode?: TravelMode,
    ): boolean => {
      if (mode) setTravelMode(mode);

      const resolvedDest = resolveEndpointQuery(resolvedGeoJson, destInput);
      if (!resolvedDest) {
        setShowDirections(true);
        if (typeof destInput === "string") setDestinationQuery(destInput);
        setRouteError(
          `Could not find destination "${
            typeof destInput === "string" ? destInput : "coordinates"
          }".`,
        );
        return false;
      }

      setDestinationWithLabel(resolvedDest);
      setShowDirections(true);
      setRouteError(null);

      if (origInput) {
        if (
          typeof origInput === "string" &&
          ["me", "my location", "gps", "current"].includes(
            origInput.trim().toLowerCase(),
          )
        ) {
          useCurrentGpsAsOrigin();
        } else {
          const resolvedOrig = resolveEndpointQuery(resolvedGeoJson, origInput);
          if (resolvedOrig) {
            setOriginWithLabel(resolvedOrig);
          } else if (typeof origInput === "string") {
            setOriginQuery(origInput);
          }
        }
      } else if (!origin) {
        useCurrentGpsAsOrigin();
      }

      mapRef.current?.flyTo([resolvedDest.lat, resolvedDest.lng], 17);
      return true;
    },
    [
      resolvedGeoJson,
      origin,
      setDestinationWithLabel,
      setOriginWithLabel,
      useCurrentGpsAsOrigin,
    ],
  );

  const triggerPlaceFocusQuery = useCallback(
    (query: string | { lat: number; lng: number; label?: string }): boolean => {
      const resolved = resolveEndpointQuery(resolvedGeoJson, query);
      if (!resolved) return false;

      mapRef.current?.flyTo([resolved.lat, resolved.lng], 17);
      placeInspectionPin({
        name: resolved.label,
        category: resolved.category || "place",
        description: resolved.description,
        lat: resolved.lat,
        lng: resolved.lng,
      });
      return true;
    },
    [resolvedGeoJson, placeInspectionPin],
  );

  useImperativeHandle(
    ref,
    () => ({
      navigateTo: triggerNavigationQuery,
      focusPlace: triggerPlaceFocusQuery,
      clearRoute: () => {
        setOriginWithLabel(null);
        setDestinationWithLabel(null);
        setRouteResult(null);
        setRouteError(null);
      },
    }),
    [
      triggerNavigationQuery,
      triggerPlaceFocusQuery,
      setOriginWithLabel,
      setDestinationWithLabel,
    ],
  );

  useEffect(() => {
    if (geoJsonData) {
      setResolvedGeoJson(geoJsonData);
      return;
    }
    let cancelled = false;

    fetch(geoJsonUrl, { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load ${geoJsonUrl}`);
        return res.json();
      })
      .then((data: GeoJSON.FeatureCollection) => {
        if (!cancelled && data?.type === "FeatureCollection") {
          setResolvedGeoJson(data);
        }
      })
      .catch((err) => console.error(err));

    return () => {
      cancelled = true;
    };
  }, [geoJsonData, geoJsonUrl]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: defaultCenter,
      zoom: defaultZoom,
      zoomControl: false,
    });

    L.control.zoom({ position: "bottomright" }).addTo(map);

    map.createPane("landPane").style.zIndex = "200";
    map.createPane("buildingPane").style.zIndex = "300";
    map.createPane("streetCasingPane").style.zIndex = "400";
    map.createPane("streetFillPane").style.zIndex = "410";
    map.createPane("routePane").style.zIndex = "450";
    map.createPane("placePane").style.zIndex = "500";

    geoLayerRef.current = L.layerGroup().addTo(map);
    streetLabelGroupRef.current = L.layerGroup().addTo(map);
    placeLabelGroupRef.current = L.layerGroup().addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);
    userLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const geoGroup = geoLayerRef.current;
    const streetLabelGroup = streetLabelGroupRef.current;
    const placeLabelGroup = placeLabelGroupRef.current;
    if (
      !map ||
      !geoGroup ||
      !streetLabelGroup ||
      !placeLabelGroup ||
      !resolvedGeoJson
    )
      return;

    geoGroup.clearLayers();
    streetLabelGroup.clearLayers();
    placeLabelGroup.clearLayers();

    const streetPolylines: { layer: L.Polyline; name: string }[] = [];
    const placeMarkers: { marker: L.Marker; priority: boolean }[] = [];

    resolvedGeoJson.features.forEach((feat) => {
      const props = feat.properties || {};
      const category = props.category || "building";
      const name = (props.name || "").trim();
      const description = props.description || "";
      const customFill = props.fillColor;

      if (category === "land") {
        const isBeach =
          /beach|sand|shore|lagoon/i.test(name) ||
          customFill?.toLowerCase() === "#fef3c7";
        const landLayer = L.geoJSON(feat, {
          pane: "landPane",
          style: {
            color: isBeach ? "#fcd34d" : "#bbf7d0",
            weight: 1.5,
            fillColor: isBeach ? "#fef3c7" : "#eef6ec",
            fillOpacity: 1,
          },
        }).addTo(geoGroup);

        landLayer.on("click", (e: L.LeafletMouseEvent) => {
          L.DomEvent.stopPropagation(e);
          placeInspectionPin({
            name: name || "Island Zone",
            category: "land",
            description,
            lat: e.latlng.lat,
            lng: e.latlng.lng,
          });
        });
        return;
      }

      if (category === "street" && feat.geometry.type === "LineString") {
        L.geoJSON(feat, {
          pane: "streetCasingPane",
          interactive: false,
          style: {
            color: "#cbd5e1",
            weight: 8,
            lineCap: "round",
            lineJoin: "round",
          },
        }).addTo(geoGroup);

        const streetLayer = L.geoJSON(feat, {
          pane: "streetFillPane",
          style: {
            color: "#ffffff",
            weight: 5.5,
            opacity: 1,
            lineCap: "round",
            lineJoin: "round",
          },
        }).addTo(geoGroup);

        streetLayer.eachLayer((sub: any) => {
          if (name && !isGenericLabel(name)) {
            streetPolylines.push({ layer: sub as L.Polyline, name });
          }

          sub.on("click", (e: L.LeafletMouseEvent) => {
            L.DomEvent.stopPropagation(e);
            placeInspectionPin({
              name: name || "Island Road",
              category: "street",
              description: description || "Public island road",
              lat: e.latlng.lat,
              lng: e.latlng.lng,
            });
          });
        });
        return;
      }

      if (category === "building") {
        const isNamed = !isGenericLabel(name);
        const buildingLayer = L.geoJSON(feat, {
          pane: "buildingPane",
          style: {
            color: isNamed ? "#94a3b8" : "#cbd5e1",
            weight: 1,
            fillColor: isNamed ? "#dbeafe" : "#e2e8f0",
            fillOpacity: 0.92,
          },
        }).addTo(geoGroup);

        buildingLayer.eachLayer((sub: any) => {
          if (isNamed) {
            sub.bindTooltip(name, {
              permanent: false,
              direction: "center",
              className: "clean-hover-tooltip",
            });
          }

          sub.on("click", (e: L.LeafletMouseEvent) => {
            L.DomEvent.stopPropagation(e);
            const center = sub.getBounds
              ? sub.getBounds().getCenter()
              : e.latlng;
            placeInspectionPin({
              name: isNamed ? name : "Residential / Local Building",
              category: "building",
              description,
              lat: center.lat,
              lng: center.lng,
            });
          });
        });
        return;
      }

      if (category === "place" && feat.geometry.type === "Point") {
        const [lng, lat] = (feat.geometry as GeoJSON.Point).coordinates;
        const badgeColor = getPlaceBadgeColor(name);
        const isPriority =
          /mosque|masjid|health|school|council|harbour|harbor|beach|police|jetty/i.test(
            name,
          );

        const placeIcon = L.divIcon({
          className: "clean-place-marker",
          html: `<div style="display:flex;align-items:center;gap:4px;transform:translate(-6px,-6px);white-space:nowrap;">
            <span style="width:11px;height:11px;border-radius:9999px;background:${badgeColor};border:2px solid #ffffff;box-shadow:0 1px 3px rgba(0,0,0,0.35);flex-shrink:0;"></span>
            <span class="place-label-text" style="font-size:11px;font-weight:700;color:#0f172a;text-shadow:-1.5px -1.5px 0 #fff,1.5px -1.5px 0 #fff,-1.5px 1.5px 0 #fff,1.5px 1.5px 0 #fff,0 1px 3px rgba(255,255,255,0.9);">${name}</span>
          </div>`,
          iconSize: [0, 0],
        });

        const marker = L.marker([lat, lng], {
          icon: placeIcon,
          pane: "placePane",
        });

        marker.on("click", (e: L.LeafletMouseEvent) => {
          L.DomEvent.stopPropagation(e);
          placeInspectionPin({
            name: name || "Point of Interest",
            category: "place",
            description,
            lat,
            lng,
          });
        });

        placeMarkers.push({ marker, priority: isPriority });
      }
    });

    const syncZoomLabels = () => {
      const z = map.getZoom();

      streetLabelGroup.clearLayers();
      if (z >= 15) {
        const labeledRoads = new Set<string>();
        const sortedStreets = [...streetPolylines].sort((a, b) => {
          const lenA = (a.layer.getLatLngs() as L.LatLng[]).length;
          const lenB = (b.layer.getLatLngs() as L.LatLng[]).length;
          return lenB - lenA;
        });

        sortedStreets.forEach(({ layer, name }) => {
          if (labeledRoads.has(name)) return;
          const marker = createInlineStreetLabel(
            map,
            layer.getLatLngs() as L.LatLng[],
            name,
          );
          if (marker) {
            streetLabelGroup.addLayer(marker);
            labeledRoads.add(name);
          }
        });
      }

      placeLabelGroup.clearLayers();
      placeMarkers.forEach(({ marker, priority }) => {
        if (z >= 16 || (z >= 15 && priority)) {
          placeLabelGroup.addLayer(marker);
        }
      });
    };

    syncZoomLabels();
    map.on("zoomend", syncZoomLabels);

    return () => {
      map.off("zoomend", syncZoomLabels);
    };
  }, [resolvedGeoJson, placeInspectionPin]);

  // Apply URL query parameters (?to=...&from=...&mode=... or ?q=...) or initial props once GeoJSON loads
  useEffect(() => {
    if (!resolvedGeoJson || hasAppliedInitialQueryRef.current) return;
    hasAppliedInitialQueryRef.current = true;

    let toParam:
      | string
      | { lat: number; lng: number; label?: string }
      | undefined = initialDestination;
    let fromParam:
      | string
      | { lat: number; lng: number; label?: string }
      | undefined = initialOrigin;
    let placeParam:
      | string
      | { lat: number; lng: number; label?: string }
      | undefined = initialPlace;
    let modeParam: TravelMode | undefined = initialMode;

    if (syncUrlQuery && typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const urlTo = params.get("to") || params.get("destination");
      const urlFrom = params.get("from") || params.get("origin");
      const urlPlace = params.get("q") || params.get("place");
      const urlMode = params.get("mode") as TravelMode | null;

      if (urlTo) toParam = urlTo;
      if (urlFrom) fromParam = urlFrom;
      if (urlPlace) placeParam = urlPlace;
      if (urlMode && ["walking", "cycling", "driving"].includes(urlMode)) {
        modeParam = urlMode;
      }
    }

    if (toParam) {
      triggerNavigationQuery(toParam, fromParam, modeParam);
    } else if (placeParam) {
      triggerPlaceFocusQuery(placeParam);
    }
  }, [
    resolvedGeoJson,
    syncUrlQuery,
    initialDestination,
    initialOrigin,
    initialPlace,
    initialMode,
    triggerNavigationQuery,
    triggerPlaceFocusQuery,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const onClick = (e: L.LeafletMouseEvent) => {
      const { lat, lng } = e.latlng;
      const coordLabel = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

      if (pickMode === "origin") {
        setOriginWithLabel({ lat, lng, label: coordLabel });
        setPickMode("none");
        return;
      }
      if (pickMode === "destination") {
        setDestinationWithLabel({ lat, lng, label: coordLabel });
        setPickMode("none");
        return;
      }

      placeInspectionPin({
        name: "Dropped Pin",
        category: "pin",
        description: `Coordinates: ${coordLabel}`,
        lat,
        lng,
      });
    };

    map.on("click", onClick);
    return () => {
      map.off("click", onClick);
    };
  }, [
    pickMode,
    placeInspectionPin,
    setOriginWithLabel,
    setDestinationWithLabel,
  ]);

  useEffect(() => {
    const routeGroup = routeLayerRef.current;
    const map = mapRef.current;
    if (!routeGroup || !map) return;

    routeGroup.clearLayers();
    if (!origin || !destination || !resolvedGeoJson) {
      setRouteResult(null);
      setRouteError(null);
      return;
    }

    const res = computeCustomRoute(
      resolvedGeoJson,
      origin,
      destination,
      travelMode,
    );
    if (!res) {
      setRouteResult(null);
      setRouteError(
        "No connected road path found. Run 'Snap & Connect Roads' in Dev Map Editor.",
      );
      return;
    }

    setRouteError(null);
    setRouteResult(res);

    L.polyline([[origin.lat, origin.lng], res.originSnap], {
      pane: "routePane",
      color: "#64748b",
      weight: 3,
      dashArray: "4, 6",
      opacity: 0.85,
    }).addTo(routeGroup);

    L.polyline([res.destinationSnap, [destination.lat, destination.lng]], {
      pane: "routePane",
      color: "#64748b",
      weight: 3,
      dashArray: "4, 6",
      opacity: 0.85,
    }).addTo(routeGroup);

    L.polyline(res.streetCoordinates, {
      pane: "routePane",
      color: "#1e3a8a",
      weight: 8,
      opacity: 0.3,
      lineCap: "round",
      lineJoin: "round",
    }).addTo(routeGroup);

    L.polyline(res.streetCoordinates, {
      pane: "routePane",
      color: "#2563eb",
      weight: 5,
      opacity: 0.98,
      lineCap: "round",
      lineJoin: "round",
    }).addTo(routeGroup);

    L.marker([origin.lat, origin.lng], {
      icon: createPinDropIcon("#059669"),
      zIndexOffset: 900,
    })
      .bindPopup(`<strong>Start:</strong> ${origin.label}`)
      .addTo(routeGroup);

    L.marker([destination.lat, destination.lng], {
      icon: createPinDropIcon("#2563eb"),
      zIndexOffset: 950,
    })
      .bindPopup(`<strong>Destination:</strong> ${destination.label}`)
      .addTo(routeGroup);

    const fullBounds = L.latLngBounds([
      [origin.lat, origin.lng],
      [destination.lat, destination.lng],
      ...res.streetCoordinates,
    ]);
    map.fitBounds(fullBounds, { padding: [70, 70] });
  }, [origin, destination, travelMode, resolvedGeoJson]);

  const handleSearchChange = (q: string) => {
    setSearchQuery(q);
    setSearchResults(queryFeatures(resolvedGeoJson, q, 8));
  };

  const handleLocateMe = () => {
    const map = mapRef.current;
    const userGroup = userLayerRef.current;
    if (!map || !userGroup || !("geolocation" in navigator)) return;

    navigator.geolocation.getCurrentPosition((pos) => {
      const { latitude, longitude } = pos.coords;
      userGroup.clearLayers();
      L.circleMarker([latitude, longitude], {
        radius: 8,
        color: "#ffffff",
        weight: 3,
        fillColor: "#2563eb",
        fillOpacity: 1,
      })
        .bindPopup("You are here")
        .addTo(userGroup);

      map.flyTo([latitude, longitude], 17);
      if (showDirections && !origin) {
        setOriginWithLabel({
          lat: latitude,
          lng: longitude,
          label: "My Location",
        });
      }
    });
  };

  const navigateToSelectedPin = () => {
    if (!selectedPin) return;
    setDestinationWithLabel({
      lat: selectedPin.lat,
      lng: selectedPin.lng,
      label: selectedPin.name,
    });
    setShowDirections(true);

    if (!origin) {
      useCurrentGpsAsOrigin();
    }
  };

  const setSelectedPinAsStart = () => {
    if (!selectedPin) return;
    setOriginWithLabel({
      lat: selectedPin.lat,
      lng: selectedPin.lng,
      label: selectedPin.name,
    });
    setShowDirections(true);
  };

  const handleSwapEndpoints = () => {
    const prevOrigin = origin;
    const prevDest = destination;
    setOriginWithLabel(prevDest);
    setDestinationWithLabel(prevOrigin);
  };

  const handleEndpointInputChange = (
    field: "origin" | "destination",
    value: string,
  ) => {
    setActiveField(field);
    if (field === "origin") {
      setOriginQuery(value);
      if (!value.trim()) setOrigin(null);
    } else {
      setDestinationQuery(value);
      if (!value.trim()) setDestination(null);
    }
    setFieldSuggestions(queryFeatures(resolvedGeoJson, value, 6));
  };

  const handleEndpointInputSubmit = (
    e: React.FormEvent,
    field: "origin" | "destination",
  ) => {
    e.preventDefault();
    const raw = field === "origin" ? originQuery : destinationQuery;
    const resolved = resolveEndpointQuery(resolvedGeoJson, raw);
    if (!resolved) return;

    if (field === "origin") {
      setOriginWithLabel(resolved);
    } else {
      setDestinationWithLabel(resolved);
    }
    setActiveField("none");
    setFieldSuggestions([]);
  };

  return (
    <div className="relative h-screen w-full bg-[#bae6fd] overflow-hidden select-none">
      <div ref={containerRef} className="h-full w-full z-0" />

      {/* Top Search & Action Bar */}
      <div className="absolute top-3 left-3 right-3 z-[1000] flex flex-wrap items-start justify-between gap-2 pointer-events-none">
        <div className="relative w-full max-w-sm pointer-events-auto">
          <div className="flex items-center bg-white/95 backdrop-blur rounded-xl shadow-md border border-slate-200 px-3 py-2.5">
            <Search className="h-4 w-4 text-slate-400 mr-2 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search mosques, cafes, health centre, roads..."
              className="w-full text-sm text-slate-800 outline-none bg-transparent"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => handleSearchChange("")}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {searchResults.length > 0 && (
            <ul className="mt-1.5 bg-white rounded-xl shadow-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
              {searchResults.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchResults([]);
                      setSearchQuery(item.name);
                      mapRef.current?.flyTo([item.lat, item.lng], 17);
                      placeInspectionPin({
                        name: item.name,
                        category: item.category,
                        description: item.description,
                        lat: item.lat,
                        lng: item.lng,
                      });
                    }}
                    className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-slate-50 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2 font-semibold text-slate-800">
                      <MapPin className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                      {item.name}
                    </span>
                    <span className="text-[10px] uppercase font-medium text-slate-400">
                      {item.category}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={handleLocateMe}
            className="flex items-center gap-1.5 bg-white/95 hover:bg-white text-slate-800 px-3.5 py-2.5 rounded-xl shadow-md border border-slate-200 text-xs font-semibold transition"
          >
            <LocateFixed className="h-4 w-4 text-blue-600" />
            My Location
          </button>

          <button
            type="button"
            onClick={() => setShowDirections((v) => !v)}
            className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl shadow-md border text-xs font-semibold transition ${
              showDirections
                ? "bg-blue-600 text-white border-blue-600"
                : "bg-white/95 hover:bg-white text-slate-800 border-slate-200"
            }`}
          >
            <Navigation className="h-4 w-4" />
            Directions
          </button>
        </div>
      </div>

      {/* Bottom Pin-Drop Information & Navigation Card */}
      {selectedPin && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-[1000] w-[calc(100%-1.5rem)] max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-rose-50 border border-rose-100 flex items-center justify-center shrink-0 mt-0.5">
                <MapPin className="h-5 w-5 text-rose-600" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900 truncate">
                    {selectedPin.name}
                  </h3>
                  <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 shrink-0">
                    {selectedPin.category}
                  </span>
                </div>
                {selectedPin.description && (
                  <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                    {selectedPin.description}
                  </p>
                )}
                <p className="text-[11px] font-mono text-slate-400 mt-1">
                  {selectedPin.lat.toFixed(5)}, {selectedPin.lng.toFixed(5)}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={clearInspectionPin}
              className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
              title="Close pin"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center gap-2">
            <button
              type="button"
              onClick={navigateToSelectedPin}
              className="flex-1 flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white py-2 px-3 rounded-xl text-xs font-semibold shadow-sm transition"
            >
              <Navigation className="h-3.5 w-3.5" />
              Navigate Here
            </button>
            <button
              type="button"
              onClick={setSelectedPinAsStart}
              className="flex items-center justify-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 py-2 px-3 rounded-xl text-xs font-semibold transition"
            >
              <Flag className="h-3.5 w-3.5 text-emerald-600" />
              Set as Start
            </button>
          </div>
        </div>
      )}

      {/* Directions Drawer with Searchable Start & Destination Queries */}
      {showDirections && (
        <div className="absolute top-16 right-3 z-[1000] w-80 bg-white rounded-2xl shadow-xl border border-slate-200 overflow-visible">
          <div className="p-3 bg-slate-50 border-b border-slate-200 rounded-t-2xl flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <Compass className="h-4 w-4 text-blue-600" />
              Island Navigation
            </span>
            <div className="flex items-center gap-1">
              {(origin || destination) && (
                <button
                  type="button"
                  onClick={handleSwapEndpoints}
                  className="p-1 text-slate-500 hover:text-blue-600 rounded-lg hover:bg-slate-200/60"
                  title="Swap start and destination"
                >
                  <ArrowUpDown className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowDirections(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="p-3 space-y-2.5 text-xs">
            <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl">
              {(
                [
                  { id: "walking", label: "Walk", icon: Footprints },
                  { id: "cycling", label: "Bike", icon: Bike },
                  { id: "driving", label: "Buggy", icon: Car },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTravelMode(id)}
                  className={`flex items-center justify-center gap-1 py-1.5 rounded-lg font-semibold transition ${
                    travelMode === id
                      ? "bg-white text-blue-600 shadow-sm"
                      : "text-slate-600"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>

            {/* START QUERY INPUT */}
            <div className="relative">
              <div className="flex justify-between mb-1">
                <span className="text-[11px] font-bold text-slate-500">
                  START
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={useCurrentGpsAsOrigin}
                    className="text-[11px] text-emerald-600 hover:underline font-semibold"
                  >
                    Use GPS
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPickMode(pickMode === "origin" ? "none" : "origin")
                    }
                    className="text-[11px] text-blue-600 hover:underline font-semibold"
                  >
                    {pickMode === "origin" ? "Tap map..." : "Pick on Map"}
                  </button>
                </div>
              </div>
              <form
                onSubmit={(e) => handleEndpointInputSubmit(e, "origin")}
                className="flex items-center bg-slate-50 border border-slate-200 focus-within:border-blue-500 rounded-xl px-2.5 py-1.5"
              >
                <input
                  type="text"
                  value={originQuery}
                  onFocus={() => {
                    setActiveField("origin");
                    setFieldSuggestions(
                      queryFeatures(resolvedGeoJson, originQuery, 6),
                    );
                  }}
                  onChange={(e) =>
                    handleEndpointInputChange("origin", e.target.value)
                  }
                  placeholder="Search start place, road, or lat,lng..."
                  className="w-full bg-transparent text-slate-800 font-medium outline-none"
                />
                {originQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setOriginWithLabel(null);
                      setFieldSuggestions([]);
                    }}
                    className="text-slate-400 hover:text-slate-600 ml-1"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </form>

              {activeField === "origin" && fieldSuggestions.length > 0 && (
                <ul className="absolute left-0 right-0 mt-1 z-[1100] bg-white rounded-xl shadow-xl border border-slate-200 divide-y divide-slate-100 max-h-44 overflow-y-auto">
                  {fieldSuggestions.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setOriginWithLabel({
                            lat: item.lat,
                            lng: item.lng,
                            label: item.name,
                          });
                          setActiveField("none");
                          setFieldSuggestions([]);
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center justify-between"
                      >
                        <span className="font-semibold text-slate-800 truncate pr-2">
                          {item.name}
                        </span>
                        <span className="text-[10px] uppercase text-slate-400 shrink-0">
                          {item.category}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* DESTINATION QUERY INPUT */}
            <div className="relative">
              <div className="flex justify-between mb-1">
                <span className="text-[11px] font-bold text-slate-500">
                  DESTINATION
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setPickMode(
                      pickMode === "destination" ? "none" : "destination",
                    )
                  }
                  className="text-[11px] text-blue-600 hover:underline font-semibold"
                >
                  {pickMode === "destination" ? "Tap map..." : "Pick on Map"}
                </button>
              </div>
              <form
                onSubmit={(e) => handleEndpointInputSubmit(e, "destination")}
                className="flex items-center bg-slate-50 border border-slate-200 focus-within:border-blue-500 rounded-xl px-2.5 py-1.5"
              >
                <input
                  type="text"
                  value={destinationQuery}
                  onFocus={() => {
                    setActiveField("destination");
                    setFieldSuggestions(
                      queryFeatures(resolvedGeoJson, destinationQuery, 6),
                    );
                  }}
                  onChange={(e) =>
                    handleEndpointInputChange("destination", e.target.value)
                  }
                  placeholder="Search destination or lat,lng..."
                  className="w-full bg-transparent text-slate-800 font-medium outline-none"
                />
                {destinationQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setDestinationWithLabel(null);
                      setFieldSuggestions([]);
                    }}
                    className="text-slate-400 hover:text-slate-600 ml-1"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </form>

              {activeField === "destination" && fieldSuggestions.length > 0 && (
                <ul className="absolute left-0 right-0 mt-1 z-[1100] bg-white rounded-xl shadow-xl border border-slate-200 divide-y divide-slate-100 max-h-44 overflow-y-auto">
                  {fieldSuggestions.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setDestinationWithLabel({
                            lat: item.lat,
                            lng: item.lng,
                            label: item.name,
                          });
                          setActiveField("none");
                          setFieldSuggestions([]);
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center justify-between"
                      >
                        <span className="font-semibold text-slate-800 truncate pr-2">
                          {item.name}
                        </span>
                        <span className="text-[10px] uppercase text-slate-400 shrink-0">
                          {item.category}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {(origin || destination) && (
              <button
                type="button"
                onClick={() => {
                  setOriginWithLabel(null);
                  setDestinationWithLabel(null);
                  setFieldSuggestions([]);
                }}
                className="w-full py-1.5 text-slate-500 hover:text-red-600 border border-slate-200 rounded-xl font-medium"
              >
                Clear Route
              </button>
            )}

            {routeError && (
              <p className="text-red-600 bg-red-50 p-2.5 rounded-xl font-medium">
                {routeError}
              </p>
            )}

            {routeResult && (
              <div className="pt-2 border-t border-slate-200 space-y-2">
                <div className="flex justify-between bg-blue-50 text-blue-950 px-3 py-2.5 rounded-xl">
                  <div>
                    <span className="text-[10px] font-bold text-blue-700 block">
                      EST. TIME
                    </span>
                    <strong className="text-sm">
                      {Math.max(
                        1,
                        Math.round(routeResult.durationSeconds / 60),
                      )}{" "}
                      min
                    </strong>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-bold text-blue-700 block">
                      DISTANCE
                    </span>
                    <strong className="text-sm">
                      {routeResult.distanceMeters} m
                    </strong>
                  </div>
                </div>

                <div className="max-h-44 overflow-y-auto space-y-1">
                  {routeResult.steps.map((s, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-2 p-2 bg-slate-50 rounded-xl border border-slate-100"
                    >
                      <CornerUpRight className="h-3.5 w-3.5 text-blue-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-slate-800 font-medium">
                          {s.instruction}
                        </p>
                        {s.distance > 0 && (
                          <span className="text-[10px] text-slate-400">
                            {s.distance} m
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
});

export default ProductionCustomMap;
