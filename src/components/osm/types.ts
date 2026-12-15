export type FeatureCategory = "land" | "street" | "building" | "place";

export interface CustomFeatureProperties {
  id: string;
  name: string;
  category: FeatureCategory;
  description?: string;
  fillColor?: string;
  updatedAt: string;
}

export interface LatLngPoint {
  lat: number;
  lng: number;
  label?: string;
}

export type TravelMode = "driving" | "walking" | "cycling";

export interface RouteStep {
  instruction: string;
  distance: number;
  duration: number;
}

export interface RouteSummary {
  distanceMeters: number;
  durationSeconds: number;
  coordinates: [number, number][];
  steps: RouteStep[];
}