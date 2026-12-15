"use client";

import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import {
  LocateFixed,
  Navigation,
  Search,
  MapPin,
  Car,
  Footprints,
  Bike,
  CornerUpRight,
} from "lucide-react";
import {
  CustomFeatureProperties,
  LatLngPoint,
  RouteSummary,
  TravelMode,
} from "./types";

interface UserMapViewProps {
  defaultCenter?: [number, number];
  defaultZoom?: number;
}

export default function UserMapView({
  defaultCenter = [4.1755, 73.5093],
  defaultZoom = 15,
}: UserMapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const userLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);

  const [userLocation, setUserLocation] = useState<LatLngPoint | null>(null);
  const [isLocating, setIsLocating] = useState(false);

  const [customPlaces, setCustomPlaces] = useState<
    Array<{ name: string; category: string; lat: number; lng: number }>
  >([]);

  const [searchQuery, setSearchQuery] = useState("");
  const [osmResults, setOsmResults] = useState<any[]>([]);

  const [origin, setOrigin] = useState<LatLngPoint | null>(null);
  const [destination, setDestination] = useState<LatLngPoint | null>(null);
  const [travelMode, setTravelMode] = useState<TravelMode>("driving");
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [isRouting, setIsRouting] = useState(false);

  // Initialize Map & Load Custom Streets/Buildings/Places
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    // @ts-ignore
    delete L.Icon.Default.prototype._getIconUrl;
    L.Icon.Default.mergeOptions({
      iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
      iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
      shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
    });

    const map = L.map(containerRef.current, {
      center: defaultCenter,
      zoom: defaultZoom,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    userLayerRef.current = L.layerGroup().addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);

    // Render custom streets, buildings & places created in Dev Mode
    fetch("/api/osm/map-data")
      .then((res) => res.json())
      .then((geoJson: GeoJSON.FeatureCollection) => {
        const searchable: Array<{
          name: string;
          category: string;
          lat: number;
          lng: number;
        }> = [];

        L.geoJSON(geoJson, {
          style: (feature) => {
            const cat = feature?.properties?.category;
            if (cat === "street") {
              return { color: "#f59e0b", weight: 5, opacity: 0.9 };
            }
            return {
              color: "#2563eb",
              fillColor: "#3b82f6",
              fillOpacity: 0.3,
              weight: 2,
            };
          },
          onEachFeature: (feature, layer: any) => {
            const props = (feature.properties || {}) as CustomFeatureProperties;
            const center = layer.getBounds
              ? layer.getBounds().getCenter()
              : layer.getLatLng();

            if (props.name && center) {
              searchable.push({
                name: props.name,
                category: props.category || "place",
                lat: center.lat,
                lng: center.lng,
              });
            }

            layer.bindPopup(
              `<div class="text-xs space-y-1">
                <span class="uppercase text-[10px] font-bold text-blue-600">${props.category}</span>
                <strong class="block text-sm text-slate-900">${props.name}</strong>
                ${props.description ? `<p class="text-slate-600">${props.description}</p>` : ""}
              </div>`
            );
          },
        }).addTo(map);

        setCustomPlaces(searchable);
      });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [defaultCenter, defaultZoom]);

  // Request User's Real-Time GPS Location
  const locateUser = () => {
    const map = mapRef.current;
    const layer = userLayerRef.current;
    if (!map || !layer || !("geolocation" in navigator)) return;

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        const revRes = await fetch(
          `/api/osm/directions?action=reverse&lat=${latitude}&lng=${longitude}`
        );
        const revData = await revRes.json();

        const point: LatLngPoint = {
          lat: latitude,
          lng: longitude,
          label: revData.address || "My Location",
        };

        setUserLocation(point);
        if (!origin) setOrigin(point);
        setIsLocating(false);

        layer.clearLayers();
        L.circle([latitude, longitude], {
          radius: accuracy,
          color: "#2563eb",
          fillOpacity: 0.12,
          weight: 1,
        }).addTo(layer);

        L.circleMarker([latitude, longitude], {
          radius: 8,
          color: "#ffffff",
          weight: 3,
          fillColor: "#2563eb",
          fillOpacity: 1,
        })
          .bindPopup(`<strong>You are here</strong><br/>${point.label}`)
          .addTo(layer);

        map.flyTo([latitude, longitude], 16);
      },
      () => setIsLocating(false),
      { enableHighAccuracy: true }
    );
  };

  // Search both Custom Places/Buildings and OpenStreetMap
  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    const res = await fetch(
      `/api/osm/directions?action=search&q=${encodeURIComponent(searchQuery)}`
    );
    const data = await res.json();
    setOsmResults(Array.isArray(data) ? data : []);
  };

  const selectDestination = (point: LatLngPoint) => {
    setDestination(point);
    setOsmResults([]);
    if (!origin && userLocation) {
      setOrigin(userLocation);
    }
    mapRef.current?.flyTo([point.lat, point.lng], 16);
  };

  // Fetch Route from Next.js Directions API Route
  useEffect(() => {
    const routeLayer = routeLayerRef.current;
    const map = mapRef.current;
    if (!routeLayer || !map || !origin || !destination) return;

    setIsRouting(true);
    const params = new URLSearchParams({
      action: "route",
      origin: `${origin.lng},${origin.lat}`,
      destination: `${destination.lng},${destination.lat}`,
      mode: travelMode,
    });

    fetch(`/api/osm/directions?${params.toString()}`)
      .then((res) => res.json())
      .then((data: RouteSummary) => {
        setIsRouting(false);
        if (!data.coordinates) return;
        setRouteSummary(data);

        routeLayer.clearLayers();
        L.marker([origin.lat, origin.lng])
          .bindPopup(`<strong>Start:</strong> ${origin.label || "Origin"}`)
          .addTo(routeLayer);
        L.marker([destination.lat, destination.lng])
          .bindPopup(`<strong>Destination:</strong> ${destination.label || "Destination"}`)
          .addTo(routeLayer);

        const poly = L.polyline(data.coordinates, {
          color: "#2563eb",
          weight: 5,
        }).addTo(routeLayer);

        map.fitBounds(poly.getBounds(), { padding: [50, 50] });
      })
      .catch(() => setIsRouting(false));
  }, [origin, destination, travelMode]);

  const matchingCustomPlaces = searchQuery.trim()
    ? customPlaces.filter((p) =>
        p.name.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : customPlaces;

  return (
    <div className="flex h-full w-full flex-col md:flex-row overflow-hidden rounded-xl border border-slate-200 bg-white">
      {/* Left Navigation & Search Panel */}
      <aside className="w-full md:w-80 border-b md:border-b-0 md:border-r border-slate-200 p-4 flex flex-col gap-3 bg-slate-50 overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
            <Navigation className="h-4 w-4 text-blue-600" />
            Explore & Directions
          </h2>
          <button
            type="button"
            onClick={locateUser}
            disabled={isLocating}
            className="flex items-center gap-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-1.5 text-xs font-medium"
          >
            <LocateFixed className={`h-3.5 w-3.5 ${isLocating ? "animate-spin" : ""}`} />
            {isLocating ? "Locating..." : "My Location"}
          </button>
        </div>

        {/* Search Input */}
        <form onSubmit={handleSearch} className="flex gap-1">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search places, buildings, streets..."
            className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            className="rounded-lg bg-slate-900 text-white px-2.5 py-1.5 text-xs"
          >
            <Search className="h-3.5 w-3.5" />
          </button>
        </form>

        {/* Custom Saved Buildings & Places Quick List */}
        {matchingCustomPlaces.length > 0 && (
          <div className="space-y-1">
            <span className="text-[11px] font-semibold uppercase text-slate-500">
              Custom Buildings & Places
            </span>
            <div className="max-h-32 overflow-y-auto space-y-1">
              {matchingCustomPlaces.map((place, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() =>
                    selectDestination({
                      lat: place.lat,
                      lng: place.lng,
                      label: place.name,
                    })
                  }
                  className="w-full text-left flex items-center justify-between bg-white hover:bg-blue-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                >
                  <span className="font-medium text-slate-800 truncate">{place.name}</span>
                  <span className="text-[10px] uppercase text-blue-600 font-semibold ml-2">
                    Go →
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* OpenStreetMap Search Results */}
        {osmResults.length > 0 && (
          <div className="space-y-1">
            <span className="text-[11px] font-semibold uppercase text-slate-500">
              OpenStreetMap Results
            </span>
            <div className="max-h-36 overflow-y-auto space-y-1">
              {osmResults.map((item) => (
                <button
                  key={item.place_id}
                  type="button"
                  onClick={() =>
                    selectDestination({
                      lat: parseFloat(item.lat),
                      lng: parseFloat(item.lon),
                      label: item.display_name,
                    })
                  }
                  className="w-full text-left flex items-start gap-1.5 bg-white hover:bg-blue-50 border border-slate-200 rounded-lg p-2 text-xs"
                >
                  <MapPin className="h-3.5 w-3.5 text-blue-600 shrink-0 mt-0.5" />
                  <span className="line-clamp-2 text-slate-700">{item.display_name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Routing Controls */}
        <div className="border-t border-slate-200 pt-3 space-y-2">
          <div className="grid grid-cols-3 gap-1 bg-slate-200/70 p-1 rounded-lg">
            {[
              { id: "driving", label: "Drive", icon: Car },
              { id: "walking", label: "Walk", icon: Footprints },
              { id: "cycling", label: "Bike", icon: Bike },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTravelMode(id as TravelMode)}
                className={`flex items-center justify-center gap-1 py-1 rounded text-xs font-medium ${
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

          <div className="text-xs space-y-1 bg-white p-2.5 rounded-lg border border-slate-200">
            <div className="truncate text-slate-600">
              <strong className="text-slate-900">From:</strong>{" "}
              {origin?.label || "Click 'My Location'"}
            </div>
            <div className="truncate text-slate-600">
              <strong className="text-slate-900">To:</strong>{" "}
              {destination?.label || "Select a place above"}
            </div>
          </div>

          {isRouting && (
            <p className="text-xs text-blue-600 text-center">Calculating route...</p>
          )}

          {routeSummary && (
            <div className="space-y-2">
              <div className="flex justify-between bg-blue-50 text-blue-900 px-3 py-2 rounded-lg text-xs font-bold">
                <span>{Math.round(routeSummary.durationSeconds / 60)} min</span>
                <span>{(routeSummary.distanceMeters / 1000).toFixed(2)} km</span>
              </div>
              <div className="max-h-44 overflow-y-auto space-y-1">
                {routeSummary.steps.map((step, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-1.5 text-[11px] bg-white p-1.5 rounded border border-slate-100"
                  >
                    <CornerUpRight className="h-3.5 w-3.5 text-blue-600 shrink-0 mt-0.5" />
                    <span>{step.instruction}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Map Canvas */}
      <div ref={containerRef} className="flex-1 min-h-[450px] z-0" />
    </div>
  );
}