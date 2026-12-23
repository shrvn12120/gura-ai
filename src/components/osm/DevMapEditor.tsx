"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import L from "leaflet";
import "@geoman-io/leaflet-geoman-free";
import {
  Save,
  Download,
  Upload,
  Trash2,
  Eye,
  EyeOff,
  GitMerge,
  Undo2,
  Redo2,
  Layers,
  MapPin,
  Route,
  Building2,
  Mountain,
  Waves,
  TrainFront,
  Pentagon,
  Zap,
  Image as ImageIcon,
  Check,
  Search,
  Crosshair,
  AlertCircle,
  Lock,
  Unlock,
  ChevronUp,
  ChevronDown,
  SlidersHorizontal,
} from "lucide-react";

export const FEATURE_CATEGORIES = [
  "land",
  "water",
  "street",
  "transit",
  "building",
  "boundary",
  "utility",
  "place",
] as const;

export type FeatureCategory = (typeof FEATURE_CATEGORIES)[number];

const POINT_CATEGORIES: FeatureCategory[] = ["place"];
const LINE_CATEGORIES: FeatureCategory[] = ["street", "transit", "utility"];
const POLYGON_CATEGORIES: FeatureCategory[] = [
  "land",
  "water",
  "building",
  "boundary",
];

export const CATEGORY_META: Record<
  FeatureCategory,
  { label: string; plural: string; color: string }
> = {
  land: { label: "Land / Park", plural: "Lands", color: "#10b981" },
  water: { label: "Water", plural: "Water", color: "#06b6d4" },
  street: { label: "Street", plural: "Streets", color: "#f59e0b" },
  transit: { label: "Transit", plural: "Transit", color: "#8b5cf6" },
  building: { label: "Building", plural: "Buildings", color: "#3b82f6" },
  boundary: { label: "Boundary", plural: "Boundaries", color: "#64748b" },
  utility: { label: "Utility", plural: "Utilities", color: "#ec4899" },
  place: { label: "Place / POI", plural: "Places", color: "#ef4444" },
};

export const CATEGORY_COLORS: Record<FeatureCategory, string> = {
  land: "#10b981",     // Emerald 500
  water: "#06b6d4",    // Cyan 500
  street: "#f59e0b",   // Amber 500
  transit: "#8b5cf6",  // Violet 500
  building: "#3b82f6", // Blue 500
  boundary: "#64748b", // Slate 500
  utility: "#ec4899",  // Pink 500
  place: "#ef4444",    // Red 500
};

const DEFAULT_VISIBLE_LAYERS = Object.fromEntries(
  FEATURE_CATEGORIES.map((cat) => [cat, true])
) as Record<FeatureCategory, boolean>;

interface DevMapEditorProps {
  geoJsonUrl?: string;
  initialGeoJson?: GeoJSON.FeatureCollection;
  defaultCenter?: [number, number];
  defaultZoom?: number;
  onSave?: (geoJson: GeoJSON.FeatureCollection) => Promise<void> | void;
}

const EMPTY_FC: GeoJSON.FeatureCollection = {
  type: "FeatureCollection",
  features: [],
};

function fixLeafletIcons() {
  // @ts-ignore
  delete L.Icon.Default.prototype._getIconUrl;
  L.Icon.Default.mergeOptions({
    iconRetinaUrl:
      "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
    iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
    shadowUrl:
      "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  });
}

function haversineMeters(a: [number, number], b: [number, number]): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function inferCategory(
  shape: string,
  activeCategory: FeatureCategory
): FeatureCategory {
  if (shape === "Marker" || shape === "CircleMarker") {
    return POINT_CATEGORIES.includes(activeCategory) ? activeCategory : "place";
  }
  if (shape === "Line") {
    return LINE_CATEGORIES.includes(activeCategory) ? activeCategory : "street";
  }
  return POLYGON_CATEGORIES.includes(activeCategory)
    ? activeCategory
    : "building";
}

function getFeatureStyle(
  cat: FeatureCategory,
  fillColor: string,
  isSelected: boolean
): L.PathOptions {
  if (LINE_CATEGORIES.includes(cat)) {
    return {
      color: isSelected ? "#ef4444" : fillColor,
      weight: isSelected ? 7 : cat === "street" ? 5 : 4,
      opacity: 0.95,
      dashArray: cat === "transit" ? "6 6" : cat === "utility" ? "3 5" : undefined,
    };
  }

  if (cat === "boundary") {
    return {
      color: isSelected ? "#ef4444" : fillColor,
      weight: isSelected ? 3 : 2,
      dashArray: "6 4",
      fillColor,
      fillOpacity: 0.06,
    };
  }

  if (cat === "land" || cat === "water") {
    return {
      color: isSelected ? "#ef4444" : fillColor,
      weight: isSelected ? 3 : 1.5,
      fillColor,
      fillOpacity: cat === "water" ? 0.55 : 0.45,
    };
  }

  return {
    color: isSelected ? "#ef4444" : "#1d4ed8",
    weight: isSelected ? 3 : 1.5,
    fillColor,
    fillOpacity: 0.65,
  };
}

export default function DevMapEditor({
  geoJsonUrl = "/api/custom-map",
  initialGeoJson,
  defaultCenter = [3.9011, 73.4682],
  defaultZoom = 16,
  onSave,
}: DevMapEditorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const editableGroupRef = useRef<L.FeatureGroup | null>(null);
  const junctionLayerRef = useRef<L.LayerGroup | null>(null);
  const baseTileRef = useRef<L.TileLayer | null>(null);

  // Interactive Reference Overlay Refs
  const overlayLayerRef = useRef<L.ImageOverlay | null>(null);
  const overlayControlsGroupRef = useRef<L.LayerGroup | null>(null);
  const overlayBoundsRef = useRef<L.LatLngBounds | null>(null);
  const overlayLockedRef = useRef<boolean>(false);
  const overlayAspectRef = useRef<number>(1);

  const [geoJson, setGeoJson] = useState<GeoJSON.FeatureCollection>(
    initialGeoJson ?? EMPTY_FC
  );
  const [history, setHistory] = useState<GeoJSON.FeatureCollection[]>([
    initialGeoJson ?? EMPTY_FC,
  ]);
  const [historyIndex, setHistoryIndex] = useState(0);

  const [activeCategory, setActiveCategory] =
    useState<FeatureCategory>("street");
  const activeCategoryRef = useRef<FeatureCategory>("street");
  useEffect(() => {
    activeCategoryRef.current = activeCategory;
  }, [activeCategory]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterCategory, setFilterCategory] = useState<
    FeatureCategory | "all"
  >("all");

  const [visibleLayers, setVisibleLayers] = useState<
    Record<FeatureCategory, boolean>
  >(DEFAULT_VISIBLE_LAYERS);
  const [showJunctions, setShowJunctions] = useState(true);
  const [showBaseTiles, setShowBaseTiles] = useState(false);

  // Mobile-first drawer state (collapsed by default on mobile so map gets full viewport)
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const [overlayOpacity, setOverlayOpacity] = useState(0.5);
  const [hasOverlay, setHasOverlay] = useState(false);
  const [overlayLocked, setOverlayLocked] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const notify = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 3000);
  };

  useEffect(() => {
    if (initialGeoJson || !geoJsonUrl) return;
    let cancelled = false;

    fetch(geoJsonUrl, { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load ${geoJsonUrl}`);
        return res.json();
      })
      .then((data: GeoJSON.FeatureCollection) => {
        if (cancelled || data?.type !== "FeatureCollection") return;
        setGeoJson(data);
        setHistory([data]);
        setHistoryIndex(0);
      })
      .catch((err) => console.error(err));

    return () => {
      cancelled = true;
    };
  }, [geoJsonUrl, initialGeoJson]);

  const commitGeoJson = useCallback(
    (next: GeoJSON.FeatureCollection) => {
      setGeoJson(next);
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIndex + 1);
        return [...sliced, next].slice(-30);
      });
      setHistoryIndex((prev) => Math.min(prev + 1, 29));
    },
    [historyIndex]
  );

  const syncFromMapToState = useCallback(() => {
    const group = editableGroupRef.current;
    if (!group) return;

    const updatedFeatures: GeoJSON.Feature[] = [];
    group.eachLayer((layer: any) => {
      if (typeof layer.toGeoJSON !== "function") return;
      const gj = layer.toGeoJSON() as GeoJSON.Feature;
      const props = layer.feature?.properties || {};
      const cat =
        (props.category as FeatureCategory) || activeCategoryRef.current;
      updatedFeatures.push({
        type: "Feature",
        properties: {
          id:
            props.id ||
            `feat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: props.name || `New ${CATEGORY_META[cat].label}`,
          category: cat,
          description: props.description || "",
          fillColor: props.fillColor || CATEGORY_COLORS[cat],
          updatedAt: new Date().toISOString(),
        },
        geometry: gj.geometry,
      });
    });

    const hiddenFeatures = geoJson.features.filter((f) => {
      const cat = (f.properties?.category as FeatureCategory) || "building";
      return !visibleLayers[cat];
    });

    commitGeoJson({
      type: "FeatureCollection",
      features: [...hiddenFeatures, ...updatedFeatures],
    });
  }, [commitGeoJson, geoJson.features, visibleLayers]);

  const renderLayersFromState = useCallback(
    (fc: GeoJSON.FeatureCollection) => {
      const map = mapRef.current;
      const group = editableGroupRef.current;
      const junctionGroup = junctionLayerRef.current;
      if (!map || !group || !junctionGroup) return;

      group.clearLayers();
      junctionGroup.clearLayers();

      const vertexCounts = new Map<
        string,
        { lat: number; lng: number; count: number }
      >();

      fc.features.forEach((feat, index) => {
        const rawCat = feat.properties?.category as FeatureCategory | undefined;
        const cat: FeatureCategory =
          rawCat && FEATURE_CATEGORIES.includes(rawCat)
            ? rawCat
            : feat.geometry.type === "Point"
            ? "place"
            : feat.geometry.type === "LineString"
            ? "street"
            : "building";

        if (!visibleLayers[cat]) return;

        const id = feat.properties?.id || `feat-${index}`;
        const name =
          feat.properties?.name || `Untitled ${CATEGORY_META[cat].label}`;
        const fillColor = feat.properties?.fillColor || CATEGORY_COLORS[cat];
        const isSelected = id === selectedId;

        if (cat === "street" && feat.geometry.type === "LineString") {
          feat.geometry.coordinates.forEach(([lng, lat]) => {
            const key = `${lat.toFixed(5)},${lng.toFixed(5)}`;
            const existing = vertexCounts.get(key);
            if (existing) existing.count += 1;
            else vertexCounts.set(key, { lat, lng, count: 1 });
          });
        }

        const leafletLayer = L.geoJSON(feat, {
          style: () => getFeatureStyle(cat, fillColor, isSelected),
          pointToLayer: (_f, latlng) =>
            L.circleMarker(latlng, {
              radius: isSelected ? 10 : 8,
              color: "#ffffff",
              weight: 2,
              fillColor: isSelected ? "#f59e0b" : fillColor,
              fillOpacity: 1,
            }),
        });

        leafletLayer.eachLayer((subLayer: any) => {
          subLayer.feature = {
            ...feat,
            properties: {
              ...feat.properties,
              id,
              name,
              category: cat,
              fillColor,
            },
          };

          subLayer.bindTooltip(`${name} (${CATEGORY_META[cat].label})`, {
            permanent: false,
            direction: "top",
          });

          subLayer.on("click", (e: L.LeafletMouseEvent) => {
            L.DomEvent.stopPropagation(e);
            setSelectedId(id);
            setMobileSheetOpen(true);
          });

          subLayer.on("pm:edit pm:dragend pm:cut", () => {
            syncFromMapToState();
          });

          group.addLayer(subLayer);
        });
      });

      if (showJunctions && visibleLayers.street) {
        vertexCounts.forEach(({ lat, lng, count }) => {
          const isConnected = count >= 2;
          L.circleMarker([lat, lng], {
            radius: isConnected ? 5 : 3.5,
            color: "#ffffff",
            weight: 1.5,
            fillColor: isConnected ? "#10b981" : "#f97316",
            fillOpacity: 1,
            interactive: false,
          }).addTo(junctionGroup);
        });
      }
    },
    [selectedId, visibleLayers, showJunctions, syncFromMapToState]
  );

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    fixLeafletIcons();

    const map = L.map(containerRef.current, {
      center: defaultCenter,
      zoom: defaultZoom,
      zoomControl: false,
    });

    L.control.zoom({ position: "bottomright" }).addTo(map);

    const tiles = L.tileLayer(
      "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
        opacity: showBaseTiles ? 0.55 : 0,
      }
    ).addTo(map);

    baseTileRef.current = tiles;

    const overlayControlsGroup = L.layerGroup().addTo(map);
    const editableGroup = L.featureGroup().addTo(map);
    const junctionGroup = L.layerGroup().addTo(map);
    overlayControlsGroupRef.current = overlayControlsGroup;
    editableGroupRef.current = editableGroup;
    junctionLayerRef.current = junctionGroup;

    // @ts-ignore
    map.pm.addControls({
      position: "topleft",
      drawMarker: true,
      drawPolyline: true,
      drawPolygon: true,
      drawRectangle: true,
      drawCircle: false,
      drawCircleMarker: false,
      drawText: false,
      editMode: true,
      dragMode: true,
      cutPolygon: true,
      removalMode: true,
      rotateMode: true,
    });

    // @ts-ignore
    map.pm.setGlobalOptions({
      layerGroup: editableGroup,
      snappable: true,
      snapDistance: 20,
      snapMiddle: true,
      allowSelfIntersection: false,
      templineStyle: { color: "#f59e0b", weight: 4 },
      hintlineStyle: { color: "#10b981", dashArray: [5, 5] },
    });

    map.on("pm:create", (e: any) => {
      const layer = e.layer;
      const inferredCategory = inferCategory(
        e.shape,
        activeCategoryRef.current
      );
      const color = CATEGORY_COLORS[inferredCategory];
      const newId = `${inferredCategory}-${Date.now()}`;

      layer.feature = {
        type: "Feature",
        properties: {
          id: newId,
          name: `New ${CATEGORY_META[inferredCategory].label}`,
          category: inferredCategory,
          description: "",
          fillColor: color,
          updatedAt: new Date().toISOString(),
        },
        geometry: layer.toGeoJSON().geometry,
      };

      if ("setStyle" in layer && typeof layer.setStyle === "function") {
        layer.setStyle(getFeatureStyle(inferredCategory, color, false));
      }

      editableGroup.addLayer(layer);
      setSelectedId(newId);
      setMobileSheetOpen(true);
      syncFromMapToState();
    });

    map.on("pm:remove", () => {
      setSelectedId(null);
      syncFromMapToState();
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-invalidate Leaflet map size whenever the mobile bottom sheet expands/collapses
  useEffect(() => {
    const timer = setTimeout(() => {
      mapRef.current?.invalidateSize();
    }, 220);
    return () => clearTimeout(timer);
  }, [mobileSheetOpen]);

  useEffect(() => {
    renderLayersFromState(geoJson);
  }, [geoJson, renderLayersFromState]);

  useEffect(() => {
    if (baseTileRef.current) {
      baseTileRef.current.setOpacity(showBaseTiles ? 0.55 : 0);
    }
  }, [showBaseTiles]);

  // Build / rebuild aspect-locked draggable corner & center move handles for the trace image overlay
  const syncOverlayControls = useCallback(
    (bounds: L.LatLngBounds, locked: boolean) => {
      const ctrlGroup = overlayControlsGroupRef.current;
      const overlay = overlayLayerRef.current;
      if (!ctrlGroup || !overlay) return;

      overlay.setBounds(bounds);
      overlayBoundsRef.current = bounds;
      ctrlGroup.clearLayers();

      const border = L.rectangle(bounds, {
        color: locked ? "#64748b" : "#f59e0b",
        weight: 1.5,
        dashArray: "6, 6",
        fill: false,
        interactive: false,
      }).addTo(ctrlGroup);

      if (locked) return;

      // Larger touch-friendly handles for mobile screens
      const cornerIcon = (cursor: string) =>
        L.divIcon({
          className: "overlay-resize-handle",
          html: `<div style="width:18px;height:18px;background:#f59e0b;border:2px solid #ffffff;border-radius:4px;box-shadow:0 1px 4px rgba(0,0,0,0.6);cursor:${cursor};"></div>`,
          iconSize: [18, 18],
          iconAnchor: [9, 9],
        });

      const moveIcon = L.divIcon({
        className: "overlay-move-handle",
        html: `<div title="Drag to move overlay" style="width:32px;height:32px;background:#0f172a;border:2px solid #f59e0b;color:#f59e0b;border-radius:9999px;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.65);cursor:move;font-size:15px;font-weight:bold;">✥</div>`,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });

      const nwMarker = L.marker(bounds.getNorthWest(), {
        draggable: true,
        icon: cornerIcon("nwse-resize"),
      }).addTo(ctrlGroup);

      const neMarker = L.marker(bounds.getNorthEast(), {
        draggable: true,
        icon: cornerIcon("nesw-resize"),
      }).addTo(ctrlGroup);

      const seMarker = L.marker(bounds.getSouthEast(), {
        draggable: true,
        icon: cornerIcon("nwse-resize"),
      }).addTo(ctrlGroup);

      const swMarker = L.marker(bounds.getSouthWest(), {
        draggable: true,
        icon: cornerIcon("nesw-resize"),
      }).addTo(ctrlGroup);

      const centerMarker = L.marker(bounds.getCenter(), {
        draggable: true,
        icon: moveIcon,
      }).addTo(ctrlGroup);

      const updateAllPositions = (b: L.LatLngBounds) => {
        overlay.setBounds(b);
        border.setBounds(b);
        nwMarker.setLatLng(b.getNorthWest());
        neMarker.setLatLng(b.getNorthEast());
        seMarker.setLatLng(b.getSouthEast());
        swMarker.setLatLng(b.getSouthWest());
        centerMarker.setLatLng(b.getCenter());
        overlayBoundsRef.current = b;
      };

      const resizeFromAnchor = (
        anchor: L.LatLng,
        dragged: L.LatLng,
        dirLat: 1 | -1,
        dirLng: 1 | -1
      ): L.LatLngBounds => {
        const aspect = overlayAspectRef.current || 1;
        const cosLat = Math.max(0.1, Math.cos((anchor.lat * Math.PI) / 180));

        const rawDLat = Math.max(0.0001, (dragged.lat - anchor.lat) * dirLat);
        const rawDLng = Math.max(0.0001, (dragged.lng - anchor.lng) * dirLng);

        const latSpan = Math.max(rawDLat, (rawDLng * cosLat) / aspect);
        const lngSpan = (latSpan * aspect) / cosLat;

        const targetLat = anchor.lat + dirLat * latSpan;
        const targetLng = anchor.lng + dirLng * lngSpan;

        return L.latLngBounds(
          [Math.min(anchor.lat, targetLat), Math.min(anchor.lng, targetLng)],
          [Math.max(anchor.lat, targetLat), Math.max(anchor.lng, targetLng)]
        );
      };

      nwMarker.on("drag", () => {
        updateAllPositions(
          resizeFromAnchor(seMarker.getLatLng(), nwMarker.getLatLng(), 1, -1)
        );
      });

      neMarker.on("drag", () => {
        updateAllPositions(
          resizeFromAnchor(swMarker.getLatLng(), neMarker.getLatLng(), 1, 1)
        );
      });

      seMarker.on("drag", () => {
        updateAllPositions(
          resizeFromAnchor(nwMarker.getLatLng(), seMarker.getLatLng(), -1, 1)
        );
      });

      swMarker.on("drag", () => {
        updateAllPositions(
          resizeFromAnchor(neMarker.getLatLng(), swMarker.getLatLng(), -1, -1)
        );
      });

      let prevCenter = bounds.getCenter();
      centerMarker.on("dragstart", () => {
        prevCenter = centerMarker.getLatLng();
      });
      centerMarker.on("drag", () => {
        const curr = centerMarker.getLatLng();
        const dLat = curr.lat - prevCenter.lat;
        const dLng = curr.lng - prevCenter.lng;
        prevCenter = curr;

        const currentBounds = overlayBoundsRef.current!;
        const shifted = L.latLngBounds(
          [
            currentBounds.getSouth() + dLat,
            currentBounds.getWest() + dLng,
          ],
          [
            currentBounds.getNorth() + dLat,
            currentBounds.getEast() + dLng,
          ]
        );
        updateAllPositions(shifted);
      });
    },
    []
  );

  const handleOverlayUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const map = mapRef.current;
    if (!file || !map) return;

    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      if (overlayLayerRef.current) {
        overlayLayerRef.current.remove();
      }
      overlayControlsGroupRef.current?.clearLayers();

      const mapBounds = map.getBounds().pad(-0.18);
      const center = mapBounds.getCenter();
      const aspect = img.width / Math.max(1, img.height);
      overlayAspectRef.current = aspect;

      const latSpan = mapBounds.getNorth() - mapBounds.getSouth();
      const cosLat = Math.max(0.1, Math.cos((center.lat * Math.PI) / 180));
      const lngSpan = (latSpan * aspect) / cosLat;

      const initialBounds = L.latLngBounds(
        [center.lat - latSpan / 2, center.lng - lngSpan / 2],
        [center.lat + latSpan / 2, center.lng + lngSpan / 2]
      );

      const overlay = L.imageOverlay(url, initialBounds, {
        opacity: overlayOpacity,
        interactive: false,
      }).addTo(map);
      overlay.bringToBack();
      overlayLayerRef.current = overlay;

      setHasOverlay(true);
      setOverlayLocked(false);
      overlayLockedRef.current = false;
      syncOverlayControls(initialBounds, false);
      notify("Trace image added — drag corners or ✥ to align");
    };
    img.src = url;
    e.target.value = "";
  };

  const toggleOverlayLock = () => {
    if (!overlayBoundsRef.current) return;
    const nextLocked = !overlayLocked;
    setOverlayLocked(nextLocked);
    overlayLockedRef.current = nextLocked;
    syncOverlayControls(overlayBoundsRef.current, nextLocked);
    notify(
      nextLocked
        ? "Overlay locked for tracing"
        : "Overlay unlocked for moving & resizing"
    );
  };

  const removeOverlay = () => {
    overlayLayerRef.current?.remove();
    overlayLayerRef.current = null;
    overlayControlsGroupRef.current?.clearLayers();
    overlayBoundsRef.current = null;
    setHasOverlay(false);
    setOverlayLocked(false);
    notify("Trace image removed");
  };

  useEffect(() => {
    if (overlayLayerRef.current) {
      overlayLayerRef.current.setOpacity(overlayOpacity);
    }
  }, [overlayOpacity]);

  const handleSelectDrawTool = (cat: FeatureCategory) => {
    setActiveCategory(cat);
    const map = mapRef.current;
    if (!map) return;
    // @ts-ignore
    map.pm.disableDraw();
    if (POINT_CATEGORIES.includes(cat)) {
      // @ts-ignore
      map.pm.enableDraw("Marker");
    } else if (LINE_CATEGORIES.includes(cat)) {
      // @ts-ignore
      map.pm.enableDraw("Line");
    } else {
      // @ts-ignore
      map.pm.enableDraw("Polygon");
    }
  };

  const handleSnapAndConnectRoads = () => {
    const SNAP_METERS = 8;
    const streets = geoJson.features.filter(
      (f) =>
        f.properties?.category === "street" && f.geometry.type === "LineString"
    );
    const others = geoJson.features.filter(
      (f) =>
        !(
          f.properties?.category === "street" &&
          f.geometry.type === "LineString"
        )
    );

    const anchors: [number, number][] = [];
    const getCanonicalCoord = (pt: [number, number]): [number, number] => {
      for (const anchor of anchors) {
        if (haversineMeters(pt, anchor) <= SNAP_METERS) {
          return anchor;
        }
      }
      anchors.push(pt);
      return pt;
    };

    const weldedStreets = streets.map((feat) => {
      const rawCoords = (feat.geometry as GeoJSON.LineString)
        .coordinates as [number, number][];
      const snappedCoords = rawCoords.map((c) => getCanonicalCoord(c));
      return {
        ...feat,
        geometry: {
          type: "LineString" as const,
          coordinates: snappedCoords,
        },
      };
    });

    const allEndpoints: [number, number][] = [];
    weldedStreets.forEach((s) => {
      const c = s.geometry.coordinates;
      if (c.length > 0) {
        allEndpoints.push(c[0]);
        allEndpoints.push(c[c.length - 1]);
      }
    });

    const connectedStreets = weldedStreets.map((feat) => {
      const coords = feat.geometry.coordinates;
      const newCoords: [number, number][] = [coords[0]];

      for (let i = 0; i < coords.length - 1; i++) {
        const a = coords[i];
        const b = coords[i + 1];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const lenSq = dx * dx + dy * dy;

        const midSplits: { t: number; pt: [number, number] }[] = [];
        if (lenSq > 0) {
          for (const ep of allEndpoints) {
            const t = ((ep[0] - a[0]) * dx + (ep[1] - a[1]) * dy) / lenSq;
            if (t > 0.03 && t < 0.97) {
              const proj: [number, number] = [a[0] + t * dx, a[1] + t * dy];
              if (haversineMeters(ep, proj) <= SNAP_METERS) {
                midSplits.push({ t, pt: ep });
              }
            }
          }
        }
        midSplits.sort((x, y) => x.t - y.t);
        midSplits.forEach((s) => newCoords.push(s.pt));
        newCoords.push(b);
      }

      return {
        ...feat,
        geometry: {
          type: "LineString" as const,
          coordinates: newCoords,
        },
      };
    });

    const nextGeoJson: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: [...others, ...connectedStreets],
    };

    commitGeoJson(nextGeoJson);
    notify(
      `Snapped & connected ${connectedStreets.length} roads (${anchors.length} nodes)`
    );
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      if (onSave) {
        await onSave(geoJson);
        notify(`Saved ${geoJson.features.length} features`);
        return;
      }

      const res = await fetch(geoJsonUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(geoJson),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to save map");
      }

      notify(`Saved ${geoJson.features.length} features to custom-map.geojson`);
    } catch (err: any) {
      notify(err.message || "Error saving map");
    } finally {
      setIsSaving(false);
    }
  };

  const selectedFeature = geoJson.features.find(
    (f) => f.properties?.id === selectedId
  );

  const updateSelectedProperty = (key: string, value: string) => {
    if (!selectedId) return;
    const updated: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: geoJson.features.map((f) => {
        if (f.properties?.id !== selectedId) return f;
        const nextProps = {
          ...f.properties,
          [key]: value,
          updatedAt: new Date().toISOString(),
        };
        if (key === "category") {
          nextProps.fillColor =
            CATEGORY_COLORS[value as FeatureCategory] || "#3b82f6";
        }
        return { ...f, properties: nextProps };
      }),
    };
    commitGeoJson(updated);
  };

  const deleteSelectedFeature = () => {
    if (!selectedId) return;
    const updated: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: geoJson.features.filter((f) => f.properties?.id !== selectedId),
    };
    setSelectedId(null);
    commitGeoJson(updated);
    notify("Feature deleted");
  };

  const handleUndo = () => {
    if (historyIndex <= 0) return;
    const prevIdx = historyIndex - 1;
    setHistoryIndex(prevIdx);
    setGeoJson(history[prevIdx]);
  };

  const handleRedo = () => {
    if (historyIndex >= history.length - 1) return;
    const nextIdx = historyIndex + 1;
    setHistoryIndex(nextIdx);
    setGeoJson(history[nextIdx]);
  };

  const handleDownloadGeoJson = () => {
    const blob = new Blob([JSON.stringify(geoJson, null, 2)], {
      type: "application/geo+json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "custom-map.geojson";
    a.click();
    URL.revokeObjectURL(url);
    notify("Downloaded custom-map.geojson");
  };

  const handleImportGeoJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target?.result));
        if (parsed.type === "FeatureCollection") {
          commitGeoJson(parsed);
          notify(`Imported ${parsed.features.length} features`);
        }
      } catch {
        notify("Invalid GeoJSON file");
      }
    };
    reader.readAsText(file);
  };

  const filteredFeatures = geoJson.features.filter((f) => {
    const cat = (f.properties?.category as FeatureCategory) || "building";
    if (filterCategory !== "all" && cat !== filterCategory) return false;
    const name = (f.properties?.name || "").toLowerCase();
    return name.includes(searchTerm.toLowerCase());
  });

  const QUICK_DRAW_TOOLS: {
    cat: FeatureCategory;
    label: string;
    icon: React.ReactNode;
  }[] = [
    { cat: "street", label: "Road", icon: <Route className="h-3.5 w-3.5" /> },
    {
      cat: "building",
      label: "Building",
      icon: <Building2 className="h-3.5 w-3.5" />,
    },
    { cat: "land", label: "Land", icon: <Mountain className="h-3.5 w-3.5" /> },
    { cat: "water", label: "Water", icon: <Waves className="h-3.5 w-3.5" /> },
    {
      cat: "transit",
      label: "Transit",
      icon: <TrainFront className="h-3.5 w-3.5" />,
    },
    {
      cat: "boundary",
      label: "Boundary",
      icon: <Pentagon className="h-3.5 w-3.5" />,
    },
    { cat: "utility", label: "Utility", icon: <Zap className="h-3.5 w-3.5" /> },
    { cat: "place", label: "Place", icon: <MapPin className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="flex flex-col lg:flex-row h-[100dvh] lg:h-[90vh] w-full overflow-hidden lg:rounded-2xl border border-border bg-background text-foreground">
      {/* Map Viewport */}
      <div className="relative flex-1 min-h-[45dvh] w-full">
        <div ref={containerRef} className="h-full w-full z-0" />

        {/* Mobile-First Scrollable Top Toolbars */}
        <div className="absolute top-2.5 left-12 right-2.5 lg:top-3 lg:left-14 lg:right-3 z-[1000] flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-1.5 lg:gap-2 pointer-events-none">
          {/* Category Draw Tools (Horizontal Touch Strip on Mobile) */}
          <div className="flex items-center gap-1 bg-card/95 text-card-foreground backdrop-blur border border-border p-1 lg:p-1.5 rounded-xl shadow-lg pointer-events-auto overflow-x-auto no-scrollbar">
            {QUICK_DRAW_TOOLS.map(({ cat, label, icon }) => {
              const isActive = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleSelectDrawTool(cat)}
                  style={
                    isActive
                      ? { backgroundColor: CATEGORY_COLORS[cat], color: "#ffffff" }
                      : undefined
                  }
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-medium shrink-0 transition-colors ${
                    isActive
                      ? "shadow-sm"
                      : "hover:bg-accent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {icon}
                  <span>{label}</span>
                </button>
              );
            })}

            <div className="h-5 w-px bg-border mx-1 shrink-0" />

            <button
              type="button"
              onClick={handleSnapAndConnectRoads}
              className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold shadow-sm shrink-0 transition-colors"
              title="Weld road endpoints within 8m and split T-junction intersections"
            >
              <GitMerge className="h-3.5 w-3.5" />
              <span>Snap & Connect</span>
            </button>
          </div>

          {/* History & File Actions */}
          <div className="flex items-center gap-1 bg-card/95 text-card-foreground backdrop-blur border border-border p-1 lg:p-1.5 rounded-xl shadow-lg pointer-events-auto self-end lg:self-auto overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={handleUndo}
              disabled={historyIndex <= 0}
              className="p-2 lg:p-1.5 rounded-lg hover:bg-accent text-foreground disabled:opacity-40 shrink-0 transition-colors"
              title="Undo"
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={historyIndex >= history.length - 1}
              className="p-2 lg:p-1.5 rounded-lg hover:bg-accent text-foreground disabled:opacity-40 shrink-0 transition-colors"
              title="Redo"
            >
              <Redo2 className="h-4 w-4" />
            </button>

            <div className="h-5 w-px bg-border mx-0.5 shrink-0" />

            <label className="flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-lg hover:bg-accent text-xs font-medium text-foreground cursor-pointer shrink-0 transition-colors">
              <Upload className="h-3.5 w-3.5 text-muted-foreground" />
              <span className="hidden sm:inline">Import</span>
              <input
                type="file"
                accept=".json,.geojson"
                onChange={handleImportGeoJson}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={handleDownloadGeoJson}
              className="flex items-center gap-1 bg-secondary hover:bg-secondary/80 text-secondary-foreground border border-border px-2.5 lg:px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold shrink-0 transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Export</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="flex items-center gap-1 bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold shrink-0 transition-colors"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{isSaving ? "Saving..." : "Save"}</span>
            </button>
          </div>
        </div>

        {/* Road Connectivity Legend */}
        <div className="absolute bottom-2.5 left-2.5 lg:bottom-3 lg:left-3 z-[1000] bg-card/90 text-card-foreground backdrop-blur border border-border px-2.5 py-1.5 lg:px-3 lg:py-2 rounded-lg text-[10px] lg:text-[11px] flex items-center gap-2.5 lg:gap-4 shadow-lg max-w-[calc(100%-56px)]">
          <span className="flex items-center gap-1.5 text-foreground truncate">
            <span className="h-2 w-2 lg:h-2.5 lg:w-2.5 rounded-full bg-emerald-500 inline-block shrink-0" />
            <span className="hidden sm:inline">Connected</span> Junction
          </span>
          <span className="flex items-center gap-1.5 text-foreground truncate">
            <span className="h-2 w-2 lg:h-2.5 lg:w-2.5 rounded-full bg-orange-500 inline-block shrink-0" />
            Dead-End
          </span>
          <button
            type="button"
            onClick={() => setShowJunctions((v) => !v)}
            className="text-primary hover:underline font-medium shrink-0 transition-colors"
          >
            {showJunctions ? "Hide" : "Show"}
          </button>
        </div>

        {statusMsg && (
          <div className="absolute bottom-12 lg:bottom-14 left-1/2 -translate-x-1/2 z-[1000] bg-emerald-600 text-white px-3.5 py-1.5 lg:px-4 lg:py-2 rounded-full text-xs font-medium shadow-xl flex items-center gap-1.5 whitespace-nowrap max-w-[92vw] truncate">
            <Check className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{statusMsg}</span>
          </div>
        )}
      </div>

      {/* GIS Inspector & Layer Panel: Collapsible Bottom Sheet on Mobile, Fixed Right Sidebar on Desktop */}
      <aside
        className={`w-full lg:w-80 bg-card text-card-foreground border-t lg:border-t-0 lg:border-l border-border flex flex-col transition-all duration-200 z-20 ${
          mobileSheetOpen ? "h-[54dvh] lg:h-full" : "h-12 lg:h-full"
        }`}
      >
        {/* Mobile Bottom-Sheet Toggle Header */}
        <button
          type="button"
          onClick={() => setMobileSheetOpen((v) => !v)}
          className="lg:hidden flex items-center justify-between px-4 h-12 shrink-0 bg-card hover:bg-accent/50 border-b border-border text-xs font-semibold"
        >
          <span className="flex items-center gap-2 text-foreground">
            <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
            {selectedFeature
              ? `Editing: ${selectedFeature.properties?.name || "Feature"}`
              : `Layers & Features (${geoJson.features.length})`}
          </span>
          <span className="flex items-center gap-1 text-muted-foreground text-[11px]">
            {mobileSheetOpen ? (
              <>
                Collapse <ChevronDown className="h-4 w-4" />
              </>
            ) : (
              <>
                Expand <ChevronUp className="h-4 w-4" />
              </>
            )}
          </span>
        </button>

        {/* Scrollable Inspector Body */}
        <div
          className={`flex-1 flex flex-col overflow-hidden ${
            mobileSheetOpen ? "flex" : "hidden lg:flex"
          }`}
        >
          <div className="p-3 border-b border-border space-y-2.5 overflow-y-auto max-h-[45%] lg:max-h-none shrink-0">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 text-foreground">
                <Layers className="h-3.5 w-3.5 text-muted-foreground" />
                Map Layers
              </h2>
              <button
                type="button"
                onClick={() => setShowBaseTiles((v) => !v)}
                className={`text-[11px] px-2.5 py-1 rounded border transition-colors ${
                  showBaseTiles
                    ? "bg-primary/15 border-primary/50 text-primary font-medium"
                    : "bg-muted/50 border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {showBaseTiles ? "OSM Ref: ON" : "OSM Ref: OFF"}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {FEATURE_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() =>
                    setVisibleLayers((prev) => ({ ...prev, [cat]: !prev[cat] }))
                  }
                  className={`flex items-center justify-between px-2.5 py-2 lg:py-1.5 rounded-lg text-xs border transition-colors ${
                    visibleLayers[cat]
                      ? "bg-secondary/80 border-border text-secondary-foreground font-medium"
                      : "bg-background/60 border-border/60 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: CATEGORY_COLORS[cat] }}
                    />
                    {CATEGORY_META[cat].plural}
                  </span>
                  {visibleLayers[cat] ? (
                    <Eye className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5 text-muted-foreground/50 shrink-0" />
                  )}
                </button>
              ))}
            </div>

            {/* Tracing Image Overlay Controls */}
            <div className="p-2.5 rounded-xl bg-muted/40 border border-border space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-[11px] font-medium bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-border/50 px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors">
                  <ImageIcon className="h-3.5 w-3.5 text-amber-500" />
                  <span>{hasOverlay ? "Replace Image" : "Add Trace Image"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleOverlayUpload}
                    className="hidden"
                  />
                </label>

                {hasOverlay && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={toggleOverlayLock}
                      className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                        overlayLocked
                          ? "bg-amber-500/15 border-amber-500/50 text-amber-600 dark:text-amber-400"
                          : "bg-secondary border-border text-secondary-foreground hover:bg-secondary/80"
                      }`}
                      title={
                        overlayLocked
                          ? "Unlock to move/resize overlay"
                          : "Lock overlay handles while drawing"
                      }
                    >
                      {overlayLocked ? (
                        <>
                          <Lock className="h-3 w-3" />
                          Locked
                        </>
                      ) : (
                        <>
                          <Unlock className="h-3 w-3" />
                          Unlocked
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={removeOverlay}
                      className="p-1.5 rounded-lg bg-secondary hover:bg-destructive/15 text-muted-foreground hover:text-destructive border border-border transition-colors"
                      title="Remove Trace Image"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {hasOverlay && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>Overlay Opacity</span>
                    <span className="font-mono text-foreground">
                      {Math.round(overlayOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.05}
                    max={1}
                    step={0.05}
                    value={overlayOpacity}
                    onChange={(e) => setOverlayOpacity(parseFloat(e.target.value))}
                    className="w-full accent-primary cursor-pointer"
                  />
                  <p className="text-[10px] text-muted-foreground">
                    {overlayLocked
                      ? "Overlay is locked so you can draw cleanly on top."
                      : "Drag amber corners to resize (ratio locked), ✥ to move."}
                  </p>
                </div>
              )}
            </div>
          </div>

          {selectedFeature ? (
            <div className="p-3 bg-muted/50 border-b border-border space-y-2.5 shrink-0">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-primary">
                  Edit Selected Feature
                </span>
                <button
                  type="button"
                  onClick={deleteSelectedFeature}
                  className="text-destructive hover:bg-destructive/15 p-1.5 rounded transition-colors"
                  title="Delete Feature"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div>
                <label className="text-[11px] text-muted-foreground block mb-1">
                  Name / Label
                </label>
                <input
                  type="text"
                  value={selectedFeature.properties?.name || ""}
                  onChange={(e) => updateSelectedProperty("name", e.target.value)}
                  className="w-full bg-background border border-input rounded-lg px-2.5 py-2 lg:py-1.5 text-sm lg:text-xs text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-muted-foreground block mb-1">
                    Category
                  </label>
                  <select
                    value={selectedFeature.properties?.category || "building"}
                    onChange={(e) =>
                      updateSelectedProperty("category", e.target.value)
                    }
                    className="w-full bg-background border border-input rounded-lg px-2 py-2 lg:py-1.5 text-sm lg:text-xs text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    {FEATURE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {CATEGORY_META[cat].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground block mb-1">
                    Color
                  </label>
                  <input
                    type="color"
                    value={selectedFeature.properties?.fillColor || "#3b82f6"}
                    onChange={(e) =>
                      updateSelectedProperty("fillColor", e.target.value)
                    }
                    className="w-full h-9 lg:h-8 bg-background border border-input rounded-lg cursor-pointer p-0.5"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] text-muted-foreground block mb-1">
                  Description
                </label>
                <input
                  type="text"
                  value={selectedFeature.properties?.description || ""}
                  onChange={(e) =>
                    updateSelectedProperty("description", e.target.value)
                  }
                  placeholder="Optional info shown on click..."
                  className="w-full bg-background border border-input rounded-lg px-2.5 py-2 lg:py-1.5 text-sm lg:text-xs text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring"
                />
              </div>
            </div>
          ) : (
            <div className="p-2.5 lg:p-3 bg-muted/30 border-b border-border text-[11px] text-muted-foreground flex items-center gap-2 shrink-0">
              <AlertCircle className="h-4 w-4 text-muted-foreground/70 shrink-0" />
              <span>
                Tap any road, building, or pin on the map to edit its name or
                drag vertices.
              </span>
            </div>
          )}

          <div className="p-3 border-b border-border space-y-2 shrink-0">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-2.5 lg:top-2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={`Search ${geoJson.features.length} features...`}
                className="w-full bg-background border border-input rounded-lg pl-8 pr-2.5 py-2 lg:py-1.5 text-sm lg:text-xs text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>
            <div className="flex gap-1 overflow-x-auto pb-0.5">
              {(["all", ...FEATURE_CATEGORIES] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilterCategory(tab)}
                  className={`px-2.5 py-1 lg:px-2 lg:py-0.5 rounded text-[11px] capitalize shrink-0 transition-colors ${
                    filterCategory === tab
                      ? "bg-primary text-primary-foreground font-medium"
                      : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-border">
            {filteredFeatures.map((feat, idx) => {
              const id = feat.properties?.id || `feat-${idx}`;
              const cat =
                (feat.properties?.category as FeatureCategory) || "building";
              const active = id === selectedId;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setSelectedId(id);
                    if (mapRef.current) {
                      const bounds = L.geoJSON(feat).getBounds();
                      if (bounds.isValid()) {
                        mapRef.current.fitBounds(bounds, {
                          maxZoom: 18,
                          padding: [50, 50],
                        });
                      }
                    }
                  }}
                  className={`w-full text-left px-3 py-2.5 lg:py-2 text-xs flex items-center justify-between hover:bg-accent hover:text-accent-foreground transition-colors ${
                    active
                      ? "bg-primary/10 border-l-2 border-primary font-medium"
                      : ""
                  }`}
                >
                  <div className="truncate pr-2">
                    <p className="font-medium text-foreground truncate">
                      {feat.properties?.name || "Unnamed"}
                    </p>
                    <span className="text-[10px] uppercase text-muted-foreground flex items-center gap-1.5 mt-0.5">
                      <span
                        className="h-1.5 w-1.5 rounded-full inline-block"
                        style={{
                          backgroundColor:
                            feat.properties?.fillColor || CATEGORY_COLORS[cat],
                        }}
                      />
                      {CATEGORY_META[cat]?.label || cat}
                    </span>
                  </div>
                  <Crosshair className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      </aside>
    </div>
  );
}