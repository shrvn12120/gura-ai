import { LatLngPoint, RouteStep, RouteSummary } from "./types";

/** Haversine distance in meters between two [lat, lng] coordinates */
export function haversineMeters(a: [number, number], b: [number, number]): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

interface GraphEdge {
  to: string;
  weight: number;
  streetName: string;
}

/**
 * Builds a routable graph from your custom GeoJSON "street" LineStrings
 * and calculates the shortest path using Dijkstra's algorithm.
 */
export function routeOnCustomStreets(
  geoJson: GeoJSON.FeatureCollection,
  origin: LatLngPoint,
  destination: LatLngPoint,
  speedMetersPerSec = 1.4 // ~5 km/h walking or adjust for golf cart/shuttle/car
): RouteSummary | null {
  const nodes = new Map<string, [number, number]>();
  const adj = new Map<string, GraphEdge[]>();

  const keyFor = (lat: number, lng: number) => `${lat.toFixed(6)},${lng.toFixed(6)}`;

  const addNode = (lat: number, lng: number) => {
    const k = keyFor(lat, lng);
    if (!nodes.has(k)) {
      nodes.set(k, [lat, lng]);
      adj.set(k, []);
    }
    return k;
  };

  // Extract all custom "street" LineStrings into graph nodes & bidirectional edges
  for (const feature of geoJson.features) {
    if (
      feature.geometry?.type === "LineString" &&
      feature.properties?.category === "street"
    ) {
      const streetName = feature.properties?.name || "Custom Path";
      const coords = feature.geometry.coordinates; // [lng, lat]

      for (let i = 0; i < coords.length - 1; i++) {
        const [lng1, lat1] = coords[i];
        const [lng2, lat2] = coords[i + 1];
        const k1 = addNode(lat1, lng1);
        const k2 = addNode(lat2, lng2);
        const dist = haversineMeters([lat1, lng1], [lat2, lng2]);

        adj.get(k1)!.push({ to: k2, weight: dist, streetName });
        adj.get(k2)!.push({ to: k1, weight: dist, streetName });
      }
    }
  }

  if (nodes.size === 0) return null;

  // Snap a coordinate to the closest vertex on your custom street network
  const findNearestNode = (target: [number, number]): string | null => {
    let bestKey: string | null = null;
    let bestDist = Infinity;
    for (const [key, coord] of nodes.entries()) {
      const d = haversineMeters(target, coord);
      if (d < bestDist) {
        bestDist = d;
        bestKey = key;
      }
    }
    return bestKey;
  };

  const startKey = findNearestNode([origin.lat, origin.lng]);
  const endKey = findNearestNode([destination.lat, destination.lng]);
  if (!startKey || !endKey) return null;

  // Dijkstra's shortest path
  const distMap = new Map<string, number>();
  const prevMap = new Map<string, { from: string; streetName: string }>();
  const visited = new Set<string>();

  for (const k of nodes.keys()) distMap.set(k, Infinity);
  distMap.set(startKey, 0);

  while (visited.size < nodes.size) {
    let u: string | null = null;
    let smallest = Infinity;
    for (const [k, d] of distMap.entries()) {
      if (!visited.has(k) && d < smallest) {
        smallest = d;
        u = k;
      }
    }
    if (!u || u === endKey) break;
    visited.add(u);

    for (const edge of adj.get(u) || []) {
      if (visited.has(edge.to)) continue;
      const alt = smallest + edge.weight;
      if (alt < (distMap.get(edge.to) ?? Infinity)) {
        distMap.set(edge.to, alt);
        prevMap.set(edge.to, { from: u, streetName: edge.streetName });
      }
    }
  }

  // Reconstruct route coordinates & turn-by-turn street steps
  const pathCoords: [number, number][] = [];
  const rawSegments: { streetName: string; distance: number }[] = [];
  let curr: string | undefined = endKey;

  while (curr) {
    pathCoords.unshift(nodes.get(curr)!);
    const prev = prevMap.get(curr);
    if (!prev) break;
    const segDist = haversineMeters(nodes.get(prev.from)!, nodes.get(curr)!);
    rawSegments.unshift({ streetName: prev.streetName, distance: segDist });
    curr = prev.from;
  }

  if (pathCoords.length < 2) return null;

  // Include connector lines from exact origin/destination to snapped street vertices
  const fullCoords: [number, number][] = [
    [origin.lat, origin.lng],
    ...pathCoords,
    [destination.lat, destination.lng],
  ];

  // Group consecutive segments on the same custom street into clean instructions
  const steps: RouteStep[] = [];
  for (const seg of rawSegments) {
    const last = steps[steps.length - 1];
    if (last && last.instruction === `Follow ${seg.streetName}`) {
      last.distance += seg.distance;
      last.duration += seg.distance / speedMetersPerSec;
    } else {
      steps.push({
        instruction: `Follow ${seg.streetName}`,
        distance: seg.distance,
        duration: seg.distance / speedMetersPerSec,
      });
    }
  }
  steps.push({
    instruction: `Arrive at ${destination.label || "Destination"}`,
    distance: 0,
    duration: 0,
  });

  const totalDistance = fullCoords.reduce((acc, pt, i) => {
    if (i === 0) return 0;
    return acc + haversineMeters(fullCoords[i - 1], pt);
  }, 0);

  return {
    distanceMeters: totalDistance,
    durationSeconds: totalDistance / speedMetersPerSec,
    coordinates: fullCoords,
    steps,
  };
}