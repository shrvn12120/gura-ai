"use client";

import React, {
  useEffect,
  useRef,
  useState,
  useCallback,
  useImperativeHandle,
  forwardRef,
  useMemo,
} from "react";
import L from "leaflet";
import { useTheme } from "next-themes";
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
  Lock,
  Unlock,
  CheckCircle2,
  Play,
} from "lucide-react";

export type TravelMode = "walking" | "cycling" | "driving";
export type MapStyleMode = "vector" | "satellite" | "hybrid";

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
  defaultMapStyle?: MapStyleMode;
  syncUrlQuery?: boolean;
  initialOrigin?: string | { lat: number; lng: number; label?: string };
  initialDestination?: string | { lat: number; lng: number; label?: string };
  initialPlace?: string | { lat: number; lng: number; label?: string };
  initialMode?: TravelMode;
  className?: string;
}

interface CustomRouteStep {
  instruction: string;
  distance: number;
  streetName: string;
  /** Cumulative meters along streetCoordinates where this step starts */
  startOffsetMeters: number;
  /** Cumulative meters along streetCoordinates where this step ends */
  endOffsetMeters: number;
}

interface CustomRouteResult {
  streetCoordinates: [number, number][];
  /** Cumulative distance in meters at each vertex of streetCoordinates */
  cumulativeVertexMeters: number[];
  originSnap: [number, number];
  destinationSnap: [number, number];
  distanceMeters: number;
  durationSeconds: number;
  steps: CustomRouteStep[];
}

interface LiveProgressState {
  snappedPoint: [number, number];
  completedCoords: [number, number][];
  remainingCoords: [number, number][];
  remainingDistanceMeters: number;
  remainingDurationSeconds: number;
  activeStepIndex: number;
  distanceToNextTurnMeters: number;
  arrived: boolean;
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

function getSpeedMps(mode: TravelMode): number {
  return mode === "driving" ? 8.3 : mode === "cycling" ? 4.2 : 1.4;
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

  const cumulativeVertexMeters: number[] = [0];
  let streetMeters = 0;
  for (let i = 0; i < streetCoords.length - 1; i++) {
    streetMeters += haversineMeters(streetCoords[i], streetCoords[i + 1]);
    cumulativeVertexMeters.push(streetMeters);
  }
  const connectorMeters =
    haversineMeters(originPt, originSnap) +
    haversineMeters(destinationSnap, destPt);
  const totalMeters = streetMeters + connectorMeters;

  const steps: CustomRouteStep[] = [];
  if (pathKeys.length >= 2) {
    let currentRoad = edgeNames[0] || "Road";
    let segmentDist = 0;
    let stepStartOffset = 0;

    for (let i = 0; i < pathKeys.length - 1; i++) {
      const pA = nodes.get(pathKeys[i])!;
      const pB = nodes.get(pathKeys[i + 1])!;
      const d = haversineMeters(pA, pB);
      const road = edgeNames[i] || "Road";

      if (i === 0) {
        segmentDist = d;
        currentRoad = road;
        stepStartOffset = 0;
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
          startOffsetMeters: stepStartOffset,
          endOffsetMeters: stepStartOffset + segmentDist,
        });
        stepStartOffset += segmentDist;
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
      startOffsetMeters: stepStartOffset,
      endOffsetMeters: stepStartOffset + segmentDist,
    });
  }

  steps.push({
    instruction: "Arrive at destination",
    distance: 0,
    streetName: "",
    startOffsetMeters: streetMeters,
    endOffsetMeters: streetMeters,
  });

  const speedMps = getSpeedMps(mode);
  return {
    streetCoordinates: streetCoords,
    cumulativeVertexMeters,
    originSnap,
    destinationSnap,
    distanceMeters: Math.round(totalMeters),
    durationSeconds: Math.round(totalMeters / speedMps),
    steps,
  };
}

/**
 * Projects user's live GPS onto the computed street route, trims completed geometry behind
 * the user, and resolves active turn step + live distance to the upcoming turn.
 */
function computeLiveRouteProgress(
  route: CustomRouteResult,
  userCoords: [number, number],
  destination: RouteEndpoint,
  mode: TravelMode,
): LiveProgressState | null {
  const coords = route.streetCoordinates;
  if (coords.length === 0) return null;

  const directDistToDest = haversineMeters(userCoords, [
    destination.lat,
    destination.lng,
  ]);
  const arrived = directDistToDest <= 15;

  if (coords.length === 1) {
    return {
      snappedPoint: coords[0],
      completedCoords: [],
      remainingCoords: coords,
      remainingDistanceMeters: Math.round(directDistToDest),
      remainingDurationSeconds: Math.round(
        directDistToDest / getSpeedMps(mode),
      ),
      activeStepIndex: arrived ? Math.max(0, route.steps.length - 1) : 0,
      distanceToNextTurnMeters: Math.round(directDistToDest),
      arrived,
    };
  }

  let bestSegIdx = 0;
  let bestProj: { point: [number, number]; t: number; dist: number } = {
    point: coords[0],
    t: 0,
    dist: Infinity,
  };

  for (let i = 0; i < coords.length - 1; i++) {
    const proj = projectPointOnSegment(userCoords, coords[i], coords[i + 1]);
    if (proj.dist < bestProj.dist) {
      bestProj = proj;
      bestSegIdx = i;
    }
  }

  // If user is more than 65m off the route network, do not trim the street line prematurely
  if (bestProj.dist > 65) {
    return null;
  }

  const segLength = haversineMeters(
    coords[bestSegIdx],
    coords[bestSegIdx + 1],
  );
  const traveledStreetMeters =
    route.cumulativeVertexMeters[bestSegIdx] + bestProj.t * segLength;
  const totalStreetMeters =
    route.cumulativeVertexMeters[route.cumulativeVertexMeters.length - 1] || 0;

  const remainingStreetMeters = Math.max(
    0,
    totalStreetMeters - traveledStreetMeters,
  );
  const destConnectorMeters = haversineMeters(route.destinationSnap, [
    destination.lat,
    destination.lng,
  ]);
  const remainingTotalMeters = arrived
    ? 0
    : Math.round(remainingStreetMeters + destConnectorMeters);

  // Split polyline at bestProj.point into completed (behind) and remaining (ahead)
  const completedCoords: [number, number][] = [
    ...coords.slice(0, bestSegIdx + 1),
    bestProj.point,
  ];
  const remainingCoords: [number, number][] = [
    bestProj.point,
    ...coords.slice(bestSegIdx + 1),
  ];

  // Determine current step index from traveledStreetMeters
  let activeStepIndex = 0;
  if (arrived) {
    activeStepIndex = Math.max(0, route.steps.length - 1);
  } else {
    for (let i = 0; i < route.steps.length; i++) {
      const st = route.steps[i];
      if (
        traveledStreetMeters >= st.startOffsetMeters - 3 &&
        traveledStreetMeters <= st.endOffsetMeters + 2
      ) {
        activeStepIndex = i;
        break;
      }
      if (traveledStreetMeters > st.endOffsetMeters) {
        activeStepIndex = Math.min(route.steps.length - 1, i + 1);
      }
    }
  }

  const activeStep = route.steps[activeStepIndex];
  const distanceToNextTurnMeters = arrived
    ? 0
    : Math.max(
        0,
        Math.round(
          (activeStep?.endOffsetMeters ?? totalStreetMeters) -
            traveledStreetMeters,
        ),
      );

  return {
    snappedPoint: bestProj.point,
    completedCoords,
    remainingCoords,
    remainingDistanceMeters: remainingTotalMeters,
    remainingDurationSeconds: Math.round(
      remainingTotalMeters / getSpeedMps(mode),
    ),
    activeStepIndex,
    distanceToNextTurnMeters,
    arrived,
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

function createUserLocationIcon(headingDeg: number | null): L.DivIcon {
  const hasHeading = headingDeg !== null && Number.isFinite(headingDeg);
  const rotation = hasHeading ? headingDeg : 0;

  return L.divIcon({
    className: "user-location-heading-icon",
    html: `<div style="position:relative;width:56px;height:56px;display:flex;align-items:center;justify-content:center;pointer-events:none;">
      ${
        hasHeading
          ? `<svg width="56" height="56" viewBox="0 0 56 56" style="position:absolute;inset:0;transform:rotate(${rotation.toFixed(
              1,
            )}deg);transition:transform 120ms linear;">
              <defs>
                <radialGradient id="user-heading-cone" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.55" />
                  <stop offset="100%" stop-color="#3b82f6" stop-opacity="0" />
                </radialGradient>
              </defs>
              <path d="M28 28 L13 4 A26 26 0 0 1 43 4 Z" fill="url(#user-heading-cone)" />
            </svg>`
          : ""
      }
      <span style="position:absolute;width:24px;height:24px;border-radius:9999px;background:rgba(59,130,246,0.22);"></span>
      <span style="position:relative;width:15px;height:15px;border-radius:9999px;background:#2563eb;border:2.5px solid #ffffff;box-shadow:0 1px 4px rgba(0,0,0,0.4);"></span>
    </div>`,
    iconSize: [56, 56],
    iconAnchor: [28, 28],
    popupAnchor: [0, -14],
  });
}

function createPinDropIcon(color = "#e11d48"): L.DivIcon {
  return L.divIcon({
    className: "custom-pindrop-icon",
    html: `<div style="position:relative;width:18px;height:36px;display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 3px 5px rgba(15,23,42,0.35));">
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
  useDarkHalo: boolean,
  zoom: number,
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

  const minSegmentMeters = zoom >= 17 ? 18 : 30;
  if (maxDist < minSegmentMeters) return null;

  const p1 = map.latLngToLayerPoint(latlngs[bestIdx]);
  const p2 = map.latLngToLayerPoint(latlngs[bestIdx + 1]);
  const midLatLng = L.latLng(
    (latlngs[bestIdx].lat + latlngs[bestIdx + 1].lat) / 2,
    (latlngs[bestIdx].lng + latlngs[bestIdx + 1].lng) / 2,
  );

  let angle = (Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180) / Math.PI;
  if (angle > 90) angle -= 180;
  if (angle < -90) angle += 180;

  const fontSize = zoom >= 17 ? 12 : zoom >= 16 ? 10.5 : 9.5;
  const textColor = useDarkHalo ? "#f8fafc" : "#334155";
  const haloColor = useDarkHalo ? "#090d16" : "#ffffff";

  const icon = L.divIcon({
    className: "inline-street-label-wrapper",
    html: `<span style="position:absolute;top:0;left:0;white-space:nowrap;font-size:${fontSize}px;font-weight:700;letter-spacing:0.04em;color:${textColor};text-shadow:-1.5px -1.5px 0 ${haloColor},1.5px -1.5px 0 ${haloColor},-1.5px 1.5px 0 ${haloColor},1.5px 1.5px 0 ${haloColor},0 0 4px ${haloColor};user-select:none;transform:translate(-50%,-50%) rotate(${angle.toFixed(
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
    defaultMapStyle = "vector",
    syncUrlQuery = true,
    initialOrigin,
    initialDestination,
    initialPlace,
    initialMode,
    className,
  },
  ref,
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const hybridOverlayRef = useRef<L.TileLayer | null>(null);
  const geoLayerRef = useRef<L.LayerGroup | null>(null);
  const streetLabelGroupRef = useRef<L.LayerGroup | null>(null);
  const placeLabelGroupRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const userLayerRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);
  const userCoordsRef = useRef<[number, number] | null>(null);
  const userAccuracyRef = useRef<number | null>(null);
  const userHeadingRef = useRef<number | null>(null);
  const geoWatchIdRef = useRef<number | null>(null);
  const compassActiveRef = useRef(false);
  const compassCleanupRef = useRef<(() => void) | null>(null);
  const droppedPinRef = useRef<L.Marker | null>(null);
  const hasAppliedInitialQueryRef = useRef(false);
  const hasFittedRouteKeyRef = useRef<string | null>(null);

  const [resolvedGeoJson, setResolvedGeoJson] =
    useState<GeoJSON.FeatureCollection | null>(geoJsonData ?? null);
  const [mapStyle, setMapStyle] = useState<MapStyleMode>(defaultMapStyle);
  const [followMe, setFollowMe] = useState(false);
  const followMeRef = useRef(false);

  const [liveUserCoords, setLiveUserCoords] = useState<[number, number] | null>(
    null,
  );
  const [isLiveNavActive, setIsLiveNavActive] = useState(false);

  useEffect(() => {
    followMeRef.current = followMe;
  }, [followMe]);

  const { resolvedTheme } = useTheme();
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const checkDark = () => {
      const htmlHasDark =
        typeof document !== "undefined" &&
        document.documentElement.classList.contains("dark");
      setIsDark(resolvedTheme === "dark" || htmlHasDark);
    };

    checkDark();

    const observer = new MutationObserver(checkDark);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    return () => observer.disconnect();
  }, [resolvedTheme]);

  const [selectedPin, setSelectedPin] = useState<SelectedPinInfo | null>(null);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [hasUserLocation, setHasUserLocation] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchMatch[]>([]);

  const [showDirections, setShowDirections] = useState(false);
  const [origin, setOrigin] = useState<RouteEndpoint | null>(null);
  const [destination, setDestination] = useState<RouteEndpoint | null>(null);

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
    if (!ep) setIsLiveNavActive(false);
  }, []);

  const setDestinationWithLabel = useCallback((ep: RouteEndpoint | null) => {
    setDestination(ep);
    setDestinationQuery(ep ? ep.label : "");
    if (!ep) setIsLiveNavActive(false);
  }, []);

  const updateUserLocationMarker = useCallback(
    (
      lat: number,
      lng: number,
      heading?: number | null,
      accuracy?: number | null,
    ) => {
      const userGroup = userLayerRef.current;
      const map = mapRef.current;
      if (!userGroup) return;

      userCoordsRef.current = [lat, lng];
      setLiveUserCoords([lat, lng]);
      setHasUserLocation(true);

      if (heading !== undefined && heading !== null && Number.isFinite(heading)) {
        userHeadingRef.current = heading;
      }
      if (
        accuracy !== undefined &&
        accuracy !== null &&
        Number.isFinite(accuracy) &&
        accuracy > 0
      ) {
        userAccuracyRef.current = accuracy;
      }

      const activeHeading = userHeadingRef.current;
      const activeAccuracy = userAccuracyRef.current ?? 15;

      if (accuracyCircleRef.current) {
        accuracyCircleRef.current.setLatLng([lat, lng]);
        accuracyCircleRef.current.setRadius(activeAccuracy);
      } else {
        accuracyCircleRef.current = L.circle([lat, lng], {
          radius: activeAccuracy,
          color: "#3b82f6",
          weight: 1.5,
          opacity: 0.55,
          fillColor: "#3b82f6",
          fillOpacity: 0.14,
          interactive: false,
        }).addTo(userGroup);
      }

      if (userMarkerRef.current) {
        userMarkerRef.current.setLatLng([lat, lng]);
        userMarkerRef.current.setIcon(createUserLocationIcon(activeHeading));
      } else {
        const marker = L.marker([lat, lng], {
          icon: createUserLocationIcon(activeHeading),
          zIndexOffset: 1000,
        })
          .bindPopup(
            `You are here (±${Math.round(activeAccuracy)}m accuracy)`,
          )
          .addTo(userGroup);
        userMarkerRef.current = marker;
      }

      if (followMeRef.current && map) {
        map.panTo([lat, lng], { animate: true, duration: 0.45 });
      }
    },
    [],
  );

  const startCompassTracking = useCallback(() => {
    if (compassActiveRef.current || typeof window === "undefined") return;

    const attachOrientationListener = () => {
      if (compassActiveRef.current) return;
      compassActiveRef.current = true;

      const onOrientation = (event: DeviceOrientationEvent) => {
        const webkitHeading = (
          event as DeviceOrientationEvent & { webkitCompassHeading?: number }
        ).webkitCompassHeading;

        let nextHeading: number | null = null;
        if (
          typeof webkitHeading === "number" &&
          Number.isFinite(webkitHeading)
        ) {
          nextHeading = webkitHeading;
        } else if (typeof event.alpha === "number" && event.alpha !== null) {
          nextHeading = (360 - event.alpha) % 360;
        }

        if (nextHeading !== null) {
          userHeadingRef.current = nextHeading;
          if (userMarkerRef.current) {
            userMarkerRef.current.setIcon(createUserLocationIcon(nextHeading));
          }
        }
      };

      window.addEventListener("deviceorientationabsolute", onOrientation, true);
      window.addEventListener("deviceorientation", onOrientation, true);

      compassCleanupRef.current = () => {
        window.removeEventListener(
          "deviceorientationabsolute",
          onOrientation,
          true,
        );
        window.removeEventListener("deviceorientation", onOrientation, true);
        compassActiveRef.current = false;
      };
    };

    try {
      const DeviceOrient = window.DeviceOrientationEvent as
        | (typeof DeviceOrientationEvent & {
            requestPermission?: () => Promise<"granted" | "denied">;
          })
        | undefined;

      if (DeviceOrient && typeof DeviceOrient.requestPermission === "function") {
        DeviceOrient.requestPermission()
          .then((res) => {
            if (res === "granted") {
              attachOrientationListener();
            }
          })
          .catch(() => {});
      } else {
        attachOrientationListener();
      }
    } catch {
      // Ignore if browser restricts DeviceOrientation outside direct gesture
    }
  }, []);

  const startLocationTracking = useCallback(
    (onPosition?: (lat: number, lng: number) => void) => {
      if (typeof window === "undefined") return;

      if (!window.isSecureContext) {
        setLocationNotice("Location requires HTTPS on mobile browsers.");
        return;
      }

      if (!("geolocation" in navigator)) {
        setLocationNotice("Geolocation is not supported on this device.");
        return;
      }

      setLocationNotice(null);
      setIsLocating(true);
      startCompassTracking();

      let hasDeliveredInitialPosition = false;
      const deliverPosition = (
        lat: number,
        lng: number,
        heading?: number | null,
        accuracy?: number | null,
      ) => {
        setIsLocating(false);
        setLocationNotice(null);
        updateUserLocationMarker(lat, lng, heading, accuracy);
        if (!hasDeliveredInitialPosition) {
          hasDeliveredInitialPosition = true;
          onPosition?.(lat, lng);
        }
      };

      if (userCoordsRef.current) {
        const [cachedLat, cachedLng] = userCoordsRef.current;
        deliverPosition(
          cachedLat,
          cachedLng,
          userHeadingRef.current,
          userAccuracyRef.current,
        );
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude, heading, accuracy } = pos.coords;
          const validHeading =
            typeof heading === "number" && !Number.isNaN(heading)
              ? heading
              : undefined;
          deliverPosition(latitude, longitude, validHeading, accuracy);
        },
        () => {},
        {
          enableHighAccuracy: false,
          maximumAge: 60000,
          timeout: 5000,
        },
      );

      const beginWatch = (highAccuracy: boolean) => {
        if (geoWatchIdRef.current !== null) {
          navigator.geolocation.clearWatch(geoWatchIdRef.current);
        }

        geoWatchIdRef.current = navigator.geolocation.watchPosition(
          (pos) => {
            const { latitude, longitude, heading, accuracy } = pos.coords;
            const validHeading =
              typeof heading === "number" && !Number.isNaN(heading)
                ? heading
                : undefined;
            deliverPosition(latitude, longitude, validHeading, accuracy);
          },
          (err) => {
            if (err.code === 1) {
              setIsLocating(false);
              setLocationNotice(
                "Location permission denied. Enable location in browser settings.",
              );
              return;
            }
            if (highAccuracy && (err.code === 2 || err.code === 3)) {
              beginWatch(false);
              return;
            }
            setIsLocating(false);
            if (!userCoordsRef.current) {
              setLocationNotice(
                "Unable to get GPS signal. Try again outdoors.",
              );
            }
          },
          {
            enableHighAccuracy: highAccuracy,
            maximumAge: highAccuracy ? 5000 : 30000,
            timeout: highAccuracy ? 12000 : 20000,
          },
        );
      };

      beginWatch(true);
    },
    [startCompassTracking, updateUserLocationMarker],
  );

  const useCurrentGpsAsOrigin = useCallback(() => {
    startLocationTracking((latitude, longitude) => {
      setOriginWithLabel({
        lat: latitude,
        lng: longitude,
        label: "My Location",
      });
      setIsLiveNavActive(true);
    });
  }, [startLocationTracking, setOriginWithLabel]);

  const handleStartLiveNavigation = useCallback(() => {
    if (!destination) return;
    setIsLiveNavActive(true);
    setFollowMe(true);
    startLocationTracking((latitude, longitude) => {
      if (!origin || origin.label === "My Location") {
        setOriginWithLabel({
          lat: latitude,
          lng: longitude,
          label: "My Location",
        });
      }
      mapRef.current?.flyTo([latitude, longitude], 18);
    });
  }, [destination, origin, setOriginWithLabel, startLocationTracking]);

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
        setIsLiveNavActive(false);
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
      maxZoom: 20,
    });

    L.control.zoom({ position: "bottomright" }).addTo(map);

    map.createPane("landPane").style.zIndex = "210";
    map.createPane("buildingPane").style.zIndex = "300";
    map.createPane("streetCasingPane").style.zIndex = "400";
    map.createPane("streetFillPane").style.zIndex = "410";
    map.createPane("routePane").style.zIndex = "450";
    map.createPane("placePane").style.zIndex = "500";

    map.on("dragstart", () => {
      if (followMeRef.current) {
        setFollowMe(false);
      }
    });

    geoLayerRef.current = L.layerGroup().addTo(map);
    streetLabelGroupRef.current = L.layerGroup().addTo(map);
    placeLabelGroupRef.current = L.layerGroup().addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);
    userLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      if (geoWatchIdRef.current !== null && "geolocation" in navigator) {
        navigator.geolocation.clearWatch(geoWatchIdRef.current);
        geoWatchIdRef.current = null;
      }
      compassCleanupRef.current?.();
      compassCleanupRef.current = null;
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      hybridOverlayRef.current = null;
      userMarkerRef.current = null;
      accuracyCircleRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const showSat = mapStyle === "satellite" || mapStyle === "hybrid";
    const showHybridLabels = mapStyle === "hybrid";

    if (showSat) {
      if (!tileLayerRef.current) {
        let fellBack = false;
        const satLayer = L.tileLayer(
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
          {
            attribution: "Tiles &copy; Esri",
            maxZoom: 20,
            maxNativeZoom: 17,
            zIndex: 1,
          },
        );

        // Fallback if Esri is blocked by CSP/network or returns an error
        satLayer.on("tileerror", () => {
          if (!fellBack) {
            fellBack = true;
            satLayer.setUrl(
              "https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}",
            );
          }
        });

        tileLayerRef.current = satLayer.addTo(map);
      }
    } else if (tileLayerRef.current) {
      tileLayerRef.current.remove();
      tileLayerRef.current = null;
    }

    if (showHybridLabels) {
      if (!hybridOverlayRef.current) {
        hybridOverlayRef.current = L.tileLayer(
          "https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
          {
            maxZoom: 20,
            maxNativeZoom: 17,
            opacity: 0.9,
            zIndex: 2,
          },
        ).addTo(map);
      }
    } else if (hybridOverlayRef.current) {
      hybridOverlayRef.current.remove();
      hybridOverlayRef.current = null;
    }
  }, [mapStyle]);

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

    const isSat = mapStyle === "satellite" || mapStyle === "hybrid";
    const useDarkHalo = isDark || isSat;

    const streetCasingLayers: L.Path[] = [];
    const streetFillLayers: L.Path[] = [];
    const streetPolylines: { layer: L.Polyline; name: string }[] = [];
    const placeMarkers: {
      marker: L.Marker;
      priority: boolean;
      name: string;
      badgeColor: string;
    }[] = [];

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
          style: isSat
            ? {
                color: isBeach
                  ? "rgba(253, 224, 71, 0.6)"
                  : "rgba(134, 239, 172, 0.45)",
                weight: 1.5,
                dashArray: "4, 4",
                fillOpacity: 0,
              }
            : {
                color: isBeach
                  ? isDark
                    ? "#4a4028"
                    : "#fcd34d"
                  : isDark
                    ? "#263244"
                    : "#bbf7d0",
                weight: 1.5,
                fillColor: isBeach
                  ? isDark
                    ? "#2a261d"
                    : "#fef3c7"
                  : isDark
                    ? "#18202c"
                    : "#eef6ec",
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
        const casingLayer = L.geoJSON(feat, {
          pane: "streetCasingPane",
          interactive: false,
          style: {
            color: isSat ? "#0f172a" : isDark ? "#0f172a" : "#cbd5e1",
            weight: 8,
            opacity: isSat ? 0.25 : 1,
            lineCap: "round",
            lineJoin: "round",
          },
        }).addTo(geoGroup);
        casingLayer.eachLayer((sub) =>
          streetCasingLayers.push(sub as L.Path),
        );

        const streetLayer = L.geoJSON(feat, {
          pane: "streetFillPane",
          style: {
            color: isSat ? "#ffffff" : isDark ? "#3b4758" : "#ffffff",
            weight: 5.5,
            opacity: isSat ? 0.35 : 1,
            lineCap: "round",
            lineJoin: "round",
          },
        }).addTo(geoGroup);

        streetLayer.eachLayer((sub: any) => {
          streetFillLayers.push(sub as L.Path);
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
          style: isSat
            ? {
                color: isNamed
                  ? "rgba(96, 165, 250, 0.9)"
                  : "rgba(248, 250, 252, 0.55)",
                weight: 1.2,
                fillColor: isNamed ? "#3b82f6" : "#0f172a",
                fillOpacity: isNamed ? 0.28 : 0.14,
              }
            : {
                color: isNamed
                  ? isDark
                    ? "#3b4f6b"
                    : "#94a3b8"
                  : isDark
                    ? "#2d3a4b"
                    : "#cbd5e1",
                weight: 1,
                fillColor: isNamed
                  ? isDark
                    ? "#253347"
                    : "#dbeafe"
                  : isDark
                    ? "#1f2937"
                    : "#e2e8f0",
                fillOpacity: 0.94,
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
          html: "",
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

        placeMarkers.push({
          marker,
          priority: isPriority,
          name,
          badgeColor,
        });
      }
    });

    const buildPlaceIcon = (
      label: string,
      badgeColor: string,
      zoom: number,
    ) => {
      const dotSize = zoom >= 17 ? 12 : zoom >= 16 ? 11 : 9.5;
      const fontSize = zoom >= 17 ? 12 : zoom >= 16 ? 11 : 10;
      const textColor = useDarkHalo ? "#f8fafc" : "#0f172a";
      const haloColor = useDarkHalo ? "#090d16" : "#ffffff";
      const dotBorder = useDarkHalo ? "#0f172a" : "#ffffff";

      return L.divIcon({
        className: "clean-place-marker",
        html: `<div style="display:flex;align-items:center;gap:4px;transform:translate(-6px,-6px);white-space:nowrap;">
          <span style="width:${dotSize}px;height:${dotSize}px;border-radius:9999px;background:${badgeColor};border:2px solid ${dotBorder};box-shadow:0 1px 3px rgba(0,0,0,0.45);flex-shrink:0;"></span>
          <span class="place-label-text" style="font-size:${fontSize}px;font-weight:700;color:${textColor};text-shadow:-1.5px -1.5px 0 ${haloColor},1.5px -1.5px 0 ${haloColor},-1.5px 1.5px 0 ${haloColor},1.5px 1.5px 0 ${haloColor},0 1px 3px ${haloColor};">${label}</span>
        </div>`,
        iconSize: [0, 0],
      });
    };

    const syncZoomLabels = () => {
      const z = map.getZoom();

      const casingWeight = z >= 18 ? 14 : z >= 17 ? 11 : z >= 16 ? 8 : 5.5;
      const fillWeight = z >= 18 ? 10 : z >= 17 ? 8 : z >= 16 ? 5.5 : 3.5;
      streetCasingLayers.forEach((l) => l.setStyle({ weight: casingWeight }));
      streetFillLayers.forEach((l) => l.setStyle({ weight: fillWeight }));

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
            useDarkHalo,
            z,
          );
          if (marker) {
            streetLabelGroup.addLayer(marker);
            labeledRoads.add(name);
          }
        });
      }

      placeLabelGroup.clearLayers();
      placeMarkers.forEach(({ marker, priority, name, badgeColor }) => {
        if (z >= 16 || (z >= 15 && priority)) {
          marker.setIcon(buildPlaceIcon(name, badgeColor, z));
          placeLabelGroup.addLayer(marker);
        }
      });
    };

    syncZoomLabels();
    map.on("zoomend", syncZoomLabels);

    return () => {
      map.off("zoomend", syncZoomLabels);
    };
  }, [resolvedGeoJson, placeInspectionPin, isDark, mapStyle]);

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
      const urlLabel = params.get("label")?.trim() || undefined;
      const urlMode = params.get("mode") as TravelMode | null;

      const withOptionalLabel = (
        raw: string,
        label?: string,
      ): string | { lat: number; lng: number; label?: string } => {
        if (!label) return raw;
        const coordMatch = raw
          .trim()
          .match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
        if (coordMatch) {
          const lat = parseFloat(coordMatch[1]);
          const lng = parseFloat(coordMatch[2]);
          if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
            return { lat, lng, label };
          }
        }
        return raw;
      };

      if (urlTo) toParam = withOptionalLabel(urlTo, urlLabel);
      if (urlFrom) fromParam = urlFrom;
      if (urlPlace) placeParam = withOptionalLabel(urlPlace, urlLabel);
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

  // 1) Compute static route whenever origin, destination, travelMode, or GeoJSON changes
  useEffect(() => {
    if (!origin || !destination || !resolvedGeoJson) {
      setRouteResult(null);
      setRouteError(null);
      hasFittedRouteKeyRef.current = null;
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

    // Enable live progress automatically if origin is "My Location" or live tracking is active
    if (origin.label === "My Location" || hasUserLocation) {
      setIsLiveNavActive(true);
    }
  }, [origin, destination, travelMode, resolvedGeoJson, hasUserLocation]);

  // 2) Compute live progress (trimmed polyline + active step) as liveUserCoords updates
  const liveProgress = useMemo<LiveProgressState | null>(() => {
    if (!routeResult || !destination || !liveUserCoords) return null;
    if (!isLiveNavActive && origin?.label !== "My Location") return null;

    return computeLiveRouteProgress(
      routeResult,
      liveUserCoords,
      destination,
      travelMode,
    );
  }, [
    routeResult,
    destination,
    liveUserCoords,
    isLiveNavActive,
    origin?.label,
    travelMode,
  ]);

  // 3) Render route polylines (trimming completed segment behind live GPS)
  useEffect(() => {
    const routeGroup = routeLayerRef.current;
    const map = mapRef.current;
    if (!routeGroup || !map) return;

    routeGroup.clearLayers();
    if (!origin || !destination || !routeResult) return;

    const isSat = mapStyle === "satellite" || mapStyle === "hybrid";
    const connectorColor = isSat ? "#e2e8f0" : "#64748b";

    if (liveProgress && liveUserCoords) {
      // Completed segment behind the user (muted dashed trail)
      if (liveProgress.completedCoords.length >= 2) {
        L.polyline(liveProgress.completedCoords, {
          pane: "routePane",
          color: isSat ? "rgba(226, 232, 240, 0.55)" : "#94a3b8",
          weight: 4.5,
          dashArray: "6, 8",
          opacity: 0.75,
          lineCap: "round",
          lineJoin: "round",
        }).addTo(routeGroup);
      }

      // Live connector from user GPS dot to snapped point on road
      if (!liveProgress.arrived) {
        L.polyline([liveUserCoords, liveProgress.snappedPoint], {
          pane: "routePane",
          color: "#60a5fa",
          weight: 3,
          dashArray: "4, 6",
          opacity: 0.9,
        }).addTo(routeGroup);
      }

      // Remaining active segment ahead of the user
      if (!liveProgress.arrived && liveProgress.remainingCoords.length >= 2) {
        L.polyline(liveProgress.remainingCoords, {
          pane: "routePane",
          color: "#1e3a8a",
          weight: 8,
          opacity: 0.35,
          lineCap: "round",
          lineJoin: "round",
        }).addTo(routeGroup);

        L.polyline(liveProgress.remainingCoords, {
          pane: "routePane",
          color: "#3b82f6",
          weight: 5.5,
          opacity: 0.98,
          lineCap: "round",
          lineJoin: "round",
        }).addTo(routeGroup);
      }
    } else {
      // Standard static route before live GPS lock
      L.polyline([[origin.lat, origin.lng], routeResult.originSnap], {
        pane: "routePane",
        color: connectorColor,
        weight: 3,
        dashArray: "4, 6",
        opacity: 0.9,
      }).addTo(routeGroup);

      L.polyline(routeResult.streetCoordinates, {
        pane: "routePane",
        color: "#1e3a8a",
        weight: 8,
        opacity: 0.35,
        lineCap: "round",
        lineJoin: "round",
      }).addTo(routeGroup);

      L.polyline(routeResult.streetCoordinates, {
        pane: "routePane",
        color: "#3b82f6",
        weight: 5,
        opacity: 0.98,
        lineCap: "round",
        lineJoin: "round",
      }).addTo(routeGroup);
    }

    // Destination connector & endpoint markers
    L.polyline(
      [routeResult.destinationSnap, [destination.lat, destination.lng]],
      {
        pane: "routePane",
        color: connectorColor,
        weight: 3,
        dashArray: "4, 6",
        opacity: 0.9,
      },
    ).addTo(routeGroup);

    if (origin.label !== "My Location") {
      L.marker([origin.lat, origin.lng], {
        icon: createPinDropIcon("#059669"),
        zIndexOffset: 900,
      })
        .bindPopup(`<strong>Start:</strong> ${origin.label}`)
        .addTo(routeGroup);
    }

    L.marker([destination.lat, destination.lng], {
      icon: createPinDropIcon("#2563eb"),
      zIndexOffset: 950,
    })
      .bindPopup(`<strong>Destination:</strong> ${destination.label}`)
      .addTo(routeGroup);

    // Fit bounds only once per route pair so live GPS updates don't fight Follow-Me camera
    const routeKey = `${origin.lat.toFixed(5)},${origin.lng.toFixed(5)}->${destination.lat.toFixed(5)},${destination.lng.toFixed(5)}`;
    if (hasFittedRouteKeyRef.current !== routeKey && !followMeRef.current) {
      hasFittedRouteKeyRef.current = routeKey;
      const fullBounds = L.latLngBounds([
        [origin.lat, origin.lng],
        [destination.lat, destination.lng],
        ...routeResult.streetCoordinates,
      ]);
      map.fitBounds(fullBounds, { padding: [70, 70] });
    }
  }, [
    origin,
    destination,
    routeResult,
    liveProgress,
    liveUserCoords,
    mapStyle,
  ]);

  const handleSearchChange = (q: string) => {
    setSearchQuery(q);
    setSearchResults(queryFeatures(resolvedGeoJson, q, 8));
  };

  const handleLocateMe = () => {
    const map = mapRef.current;
    if (!map) return;

    startLocationTracking((latitude, longitude) => {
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

  const handleToggleFollowMe = () => {
    const next = !followMe;
    setFollowMe(next);
    if (next) {
      startLocationTracking((latitude, longitude) => {
        mapRef.current?.flyTo([latitude, longitude], 18);
      });
    }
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

  const isSatBg = mapStyle === "satellite" || mapStyle === "hybrid";
  const activeStep =
    routeResult && liveProgress
      ? routeResult.steps[liveProgress.activeStepIndex]
      : routeResult?.steps[0];

  const displayedDistance = liveProgress
    ? liveProgress.remainingDistanceMeters
    : routeResult?.distanceMeters ?? 0;
  const displayedDurationSec = liveProgress
    ? liveProgress.remainingDurationSeconds
    : routeResult?.durationSeconds ?? 0;

  return (
    <div
      className={`relative ${
        className ?? "h-screen"
      } w-full bg-[#bae6fd] dark:bg-[#0b1220] overflow-hidden select-none transition-colors`}
    >
     

      <style jsx global>{`
        .leaflet-container {
          background-color: ${isSatBg
            ? "#06111c"
            : isDark
              ? "#0b1220"
              : "#bae6fd"} !important;
          font-family: inherit;
        }
        .leaflet-tile-pane {
          z-index: 200 !important;
          opacity: 1 !important;
          visibility: visible !important;
        }
        .leaflet-tile {
          max-width: none !important;
          max-height: none !important;
          visibility: visible !important;
        }
       .dark .leaflet-control-zoom {
          border-color: #27272a !important;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.45) !important;
        }
        .dark .leaflet-control-zoom a {
          background-color: #18181b !important;
          color: #f4f4f5 !important;
          border-bottom-color: #27272a !important;
        }
        .dark .leaflet-control-zoom a:hover {
          background-color: #27272a !important;
        }
        .dark .leaflet-popup-content-wrapper,
        .dark .leaflet-popup-tip {
          background-color: #18181b !important;
          color: #f4f4f5 !important;
          border: 1px solid #27272a;
        }
        .dark .leaflet-control-attribution {
          background: rgba(24, 24, 27, 0.8) !important;
          color: #a1a1aa !important;
        }
        .dark .leaflet-control-attribution a {
          color: #60a5fa !important;
        }
        .dark .clean-hover-tooltip {
          background-color: #18181b !important;
          color: #f4f4f5 !important;
          border-color: #27272a !important;
      `}</style>
      <div ref={containerRef} className="h-full w-full z-0" />

      {/* Top Search, Turn-by-Turn Banner & Action Bar */}
      <div className="absolute top-3 left-3 right-3 z-[1000] flex flex-wrap items-start justify-between gap-2 pointer-events-none">
        <div className="flex flex-col gap-2 w-full max-w-sm pointer-events-auto">
          <div className="relative w-full">
            <div className="flex items-center bg-white/95 dark:bg-zinc-900/95 backdrop-blur rounded-xl shadow-md border border-slate-200 dark:border-zinc-800 px-3 py-2.5">
              <Search className="h-4 w-4 text-slate-400 dark:text-zinc-500 mr-2 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Search mosques, cafes, health centre, roads..."
                className="w-full text-sm text-slate-800 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 outline-none bg-transparent"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => handleSearchChange("")}
                  className="text-slate-400 hover:text-slate-600 dark:text-zinc-500 dark:hover:text-zinc-300"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {searchResults.length > 0 && (
              <ul className="mt-1.5 bg-white dark:bg-zinc-900 rounded-xl shadow-xl border border-slate-200 dark:border-zinc-800 divide-y divide-slate-100 dark:divide-zinc-800 overflow-hidden">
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
                      className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-slate-50 dark:hover:bg-zinc-800/80 flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2 font-semibold text-slate-800 dark:text-zinc-100">
                        <MapPin className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                        {item.name}
                      </span>
                      <span className="text-[10px] uppercase font-medium text-slate-400 dark:text-zinc-500">
                        {item.category}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Live Turn-by-Turn Upcoming Maneuver Pill (stacked cleanly below search) */}
          {routeResult &&
            liveProgress &&
            activeStep &&
            searchResults.length === 0 && (
              <div
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-2xl shadow-xl border backdrop-blur ${
                  liveProgress.arrived
                    ? "bg-emerald-600 text-white border-emerald-500"
                    : "bg-blue-600 text-white border-blue-500"
                }`}
              >
                <div className="h-9 w-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                  {liveProgress.arrived ? (
                    <CheckCircle2 className="h-5 w-5 text-white" />
                  ) : (
                    <CornerUpRight className="h-5 w-5 text-white" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  {!liveProgress.arrived && (
                    <span className="text-[10px] font-bold uppercase tracking-wider text-blue-100 block">
                      {liveProgress.distanceToNextTurnMeters > 0
                        ? `In ${liveProgress.distanceToNextTurnMeters} m`
                        : "Now"}
                    </span>
                  )}
                  <p className="text-xs sm:text-sm font-bold leading-snug truncate">
                    {activeStep.instruction}
                  </p>
                  <span className="text-[10px] text-blue-100 block mt-0.5">
                    {liveProgress.arrived
                      ? `Arrived at ${destination?.label}`
                      : `${displayedDistance} m left • ~${Math.max(
                          1,
                          Math.round(displayedDurationSec / 60),
                        )} min`}
                  </span>
                </div>
              </div>
            )}
        </div>

        <div className="flex flex-col items-end gap-1.5 pointer-events-auto">
          <div className="flex flex-wrap items-center justify-end gap-2">
            {/* 3-Way Map Style Switcher: Vector | Satellite | Hybrid */}
            <div
              className="flex items-center bg-white/95 dark:bg-zinc-900/95 backdrop-blur p-1 rounded-xl shadow-md border border-slate-200 dark:border-zinc-800 text-xs font-semibold"
              role="group"
              aria-label="Map layer style"
            >
              {(
                [
                  { id: "vector", label: "Vector" },
                  { id: "satellite", label: "Satellite" },
                  // { id: "hybrid", label: "Hybrid" },
                ] as const
              ).map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMapStyle(id)}
                  className={`px-2.5 py-1.5 rounded-lg transition ${
                    mapStyle === id
                      ? "bg-blue-600 text-white shadow-sm"
                      : "text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* My Location + Follow-Me Lock Split Control */}
            <div className="flex items-center bg-white/95 dark:bg-zinc-900/95 rounded-xl shadow-md border border-slate-200 dark:border-zinc-800 overflow-hidden">
              <button
                type="button"
                onClick={handleLocateMe}
                className="flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-zinc-800 text-slate-800 dark:text-zinc-100 px-3 py-2.5 text-xs font-semibold transition"
              >
                <LocateFixed
                  className={`h-4 w-4 text-blue-600 dark:text-blue-400 ${
                    isLocating ? "animate-pulse" : ""
                  }`}
                />
                {isLocating ? "Locating..." : "My Location"}
              </button>

              <button
                type="button"
                onClick={handleToggleFollowMe}
                title={
                  followMe
                    ? "Follow-Me Camera Locked (tap to unlock)"
                    : "Lock Camera to Follow My Location"
                }
                className={`flex items-center gap-1 px-2.5 py-2.5 border-l border-slate-200 dark:border-zinc-800 text-xs font-semibold transition ${
                  followMe
                    ? "bg-blue-600 text-white"
                    : hasUserLocation
                      ? "text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800"
                      : "text-slate-400 dark:text-zinc-500 hover:bg-slate-50 dark:hover:bg-zinc-800"
                }`}
              >
                {followMe ? (
                  <Lock className="h-3.5 w-3.5" />
                ) : (
                  <Unlock className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">
                  {followMe ? "Following" : "Follow"}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowDirections((v) => !v)}
              className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl shadow-md border text-xs font-semibold transition ${
                showDirections
                  ? "bg-blue-600 text-white border-blue-600"
                  : "bg-white/95 hover:bg-white dark:bg-zinc-900/95 dark:hover:bg-zinc-900 text-slate-800 dark:text-zinc-100 border-slate-200 dark:border-zinc-800"
              }`}
            >
              <Navigation className="h-4 w-4" />
              Directions
            </button>
          </div>

          {locationNotice && (
            <div className="flex items-center gap-2 bg-amber-50 dark:bg-zinc-900 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70 px-3 py-1.5 rounded-xl shadow-md text-[11px] font-medium max-w-xs">
              <span>{locationNotice}</span>
              <button
                type="button"
                onClick={() => setLocationNotice(null)}
                className="text-amber-600 dark:text-amber-400 hover:opacity-75 shrink-0"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
      {/* Bottom Pin-Drop Information & Navigation Card */}
      {selectedPin && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-[1000] w-[calc(100%-1.5rem)] max-w-md bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-zinc-800 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-100 dark:border-rose-900/60 flex items-center justify-center shrink-0 mt-0.5">
                <MapPin className="h-5 w-5 text-rose-600 dark:text-rose-400" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100 truncate">
                    {selectedPin.name}
                  </h3>
                  <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 shrink-0">
                    {selectedPin.category}
                  </span>
                </div>
                {selectedPin.description && (
                  <p className="text-xs text-slate-600 dark:text-zinc-400 mt-1 line-clamp-2">
                    {selectedPin.description}
                  </p>
                )}
                <p className="text-[11px] font-mono text-slate-400 dark:text-zinc-500 mt-1">
                  {selectedPin.lat.toFixed(5)}, {selectedPin.lng.toFixed(5)}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={clearInspectionPin}
              className="p-1 text-slate-400 hover:text-slate-600 dark:text-zinc-500 dark:hover:text-zinc-300 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800"
              title="Close pin"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-zinc-800 flex items-center gap-2">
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
              className="flex items-center justify-center gap-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-100 py-2 px-3 rounded-xl text-xs font-semibold transition"
            >
              <Flag className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              Set as Start
            </button>
          </div>
        </div>
      )}

      {/* Directions Drawer with Searchable Start & Destination Queries */}
      {showDirections && (
        <div className="absolute top-16 right-3 z-[1000] w-80 bg-white dark:bg-zinc-900 rounded-2xl shadow-xl border border-slate-200 dark:border-zinc-800 overflow-visible">
          <div className="p-3 bg-slate-50 dark:bg-zinc-900/90 border-b border-slate-200 dark:border-zinc-800 rounded-t-2xl flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800 dark:text-zinc-100 flex items-center gap-1.5">
              <Compass className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              Island Navigation
            </span>
            <div className="flex items-center gap-1">
              {(origin || destination) && (
                <button
                  type="button"
                  onClick={handleSwapEndpoints}
                  className="p-1 text-slate-500 hover:text-blue-600 dark:text-zinc-400 dark:hover:text-blue-400 rounded-lg hover:bg-slate-200/60 dark:hover:bg-zinc-800"
                  title="Swap start and destination"
                >
                  <ArrowUpDown className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowDirections(false)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:text-zinc-500 dark:hover:text-zinc-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="p-3 space-y-2.5 text-xs">
            <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-zinc-800 p-1 rounded-xl">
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
                      ? "bg-white dark:bg-zinc-900 text-blue-600 dark:text-blue-400 shadow-sm"
                      : "text-slate-600 dark:text-zinc-400"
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
                <span className="text-[11px] font-bold text-slate-500 dark:text-zinc-400">
                  START
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={useCurrentGpsAsOrigin}
                    className="text-[11px] text-emerald-600 dark:text-emerald-400 hover:underline font-semibold"
                  >
                    Use GPS
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPickMode(pickMode === "origin" ? "none" : "origin")
                    }
                    className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold"
                  >
                    {pickMode === "origin" ? "Tap map..." : "Pick on Map"}
                  </button>
                </div>
              </div>
              <form
                onSubmit={(e) => handleEndpointInputSubmit(e, "origin")}
                className="flex items-center bg-slate-50 dark:bg-zinc-800/80 border border-slate-200 dark:border-zinc-700 focus-within:border-blue-500 rounded-xl px-2.5 py-1.5"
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
                  className="w-full bg-transparent text-slate-800 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 font-medium outline-none"
                />
                {originQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setOriginWithLabel(null);
                      setFieldSuggestions([]);
                    }}
                    className="text-slate-400 hover:text-slate-600 dark:text-zinc-500 dark:hover:text-zinc-300 ml-1"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </form>

              {activeField === "origin" && fieldSuggestions.length > 0 && (
                <ul className="absolute left-0 right-0 mt-1 z-[1100] bg-white dark:bg-zinc-900 rounded-xl shadow-xl border border-slate-200 dark:border-zinc-800 divide-y divide-slate-100 dark:divide-zinc-800 max-h-44 overflow-y-auto">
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
                        className="w-full text-left px-3 py-2 hover:bg-slate-50 dark:hover:bg-zinc-800 flex items-center justify-between"
                      >
                        <span className="font-semibold text-slate-800 dark:text-zinc-100 truncate pr-2">
                          {item.name}
                        </span>
                        <span className="text-[10px] uppercase text-slate-400 dark:text-zinc-500 shrink-0">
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
                <span className="text-[11px] font-bold text-slate-500 dark:text-zinc-400">
                  DESTINATION
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setPickMode(
                      pickMode === "destination" ? "none" : "destination",
                    )
                  }
                  className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold"
                >
                  {pickMode === "destination" ? "Tap map..." : "Pick on Map"}
                </button>
              </div>
              <form
                onSubmit={(e) => handleEndpointInputSubmit(e, "destination")}
                className="flex items-center bg-slate-50 dark:bg-zinc-800/80 border border-slate-200 dark:border-zinc-700 focus-within:border-blue-500 rounded-xl px-2.5 py-1.5"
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
                  className="w-full bg-transparent text-slate-800 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 font-medium outline-none"
                />
                {destinationQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setDestinationWithLabel(null);
                      setFieldSuggestions([]);
                    }}
                    className="text-slate-400 hover:text-slate-600 dark:text-zinc-500 dark:hover:text-zinc-300 ml-1"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </form>

              {activeField === "destination" && fieldSuggestions.length > 0 && (
                <ul className="absolute left-0 right-0 mt-1 z-[1100] bg-white dark:bg-zinc-900 rounded-xl shadow-xl border border-slate-200 dark:border-zinc-800 divide-y divide-slate-100 dark:divide-zinc-800 max-h-44 overflow-y-auto">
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
                        className="w-full text-left px-3 py-2 hover:bg-slate-50 dark:hover:bg-zinc-800 flex items-center justify-between"
                      >
                        <span className="font-semibold text-slate-800 dark:text-zinc-100 truncate pr-2">
                          {item.name}
                        </span>
                        <span className="text-[10px] uppercase text-slate-400 dark:text-zinc-500 shrink-0">
                          {item.category}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {(origin || destination) && (
              <div className="flex items-center gap-2">
                {routeResult && !isLiveNavActive && (
                  <button
                    type="button"
                    onClick={handleStartLiveNavigation}
                    className="flex-1 flex items-center justify-center gap-1.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold shadow-sm transition"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Start Live Nav
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setOriginWithLabel(null);
                    setDestinationWithLabel(null);
                    setFieldSuggestions([]);
                  }}
                  className={`${
                    routeResult && !isLiveNavActive ? "px-3" : "w-full"
                  } py-1.5 text-slate-500 hover:text-red-600 dark:text-zinc-400 dark:hover:text-red-400 border border-slate-200 dark:border-zinc-800 rounded-xl font-medium`}
                >
                  Clear Route
                </button>
              </div>
            )}

            {routeError && (
              <p className="text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/50 p-2.5 rounded-xl font-medium">
                {routeError}
              </p>
            )}

            {routeResult && (
              <div className="pt-2 border-t border-slate-200 dark:border-zinc-800 space-y-2">
                <div className="flex justify-between bg-blue-50 dark:bg-blue-950/50 text-blue-950 dark:text-blue-100 px-3 py-2.5 rounded-xl">
                  <div>
                    <span className="text-[10px] font-bold text-blue-700 dark:text-blue-400 block">
                      {liveProgress ? "REMAINING TIME" : "EST. TIME"}
                    </span>
                    <strong className="text-sm">
                      {liveProgress?.arrived
                        ? "Arrived"
                        : `${Math.max(1, Math.round(displayedDurationSec / 60))} min`}
                    </strong>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-bold text-blue-700 dark:text-blue-400 block">
                      {liveProgress ? "REMAINING DIST." : "DISTANCE"}
                    </span>
                    <strong className="text-sm">{displayedDistance} m</strong>
                  </div>
                </div>

                <div className="max-h-44 overflow-y-auto space-y-1">
                  {routeResult.steps.map((s, idx) => {
                    const isActive =
                      liveProgress && idx === liveProgress.activeStepIndex;
                    const isCompleted =
                      liveProgress && idx < liveProgress.activeStepIndex;

                    return (
                      <div
                        key={idx}
                        className={`flex items-start gap-2 p-2 rounded-xl border transition ${
                          isActive
                            ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                            : isCompleted
                              ? "bg-slate-50/60 dark:bg-zinc-900/40 border-slate-100 dark:border-zinc-800/60 opacity-55"
                              : "bg-slate-50 dark:bg-zinc-800/60 border-slate-100 dark:border-zinc-800"
                        }`}
                      >
                        {isCompleted ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                        ) : (
                          <CornerUpRight
                            className={`h-3.5 w-3.5 shrink-0 mt-0.5 ${
                              isActive
                                ? "text-white"
                                : "text-blue-600 dark:text-blue-400"
                            }`}
                          />
                        )}
                        <div className="min-w-0">
                          <p
                            className={`font-medium ${
                              isActive
                                ? "text-white font-semibold"
                                : "text-slate-800 dark:text-zinc-200"
                            }`}
                          >
                            {s.instruction}
                          </p>
                          {isActive &&
                          !liveProgress.arrived &&
                          liveProgress.distanceToNextTurnMeters > 0 ? (
                            <span className="text-[10px] font-semibold text-blue-100">
                              {liveProgress.distanceToNextTurnMeters} m to turn
                            </span>
                          ) : (
                            s.distance > 0 && (
                              <span
                                className={`text-[10px] ${
                                  isActive
                                    ? "text-blue-100"
                                    : "text-slate-400 dark:text-zinc-500"
                                }`}
                              >
                                {s.distance} m
                              </span>
                            )
                          )}
                        </div>
                      </div>
                    );
                  })}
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