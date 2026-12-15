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
  Image as ImageIcon,
  Check,
  Search,
  Crosshair,
  AlertCircle,
  Lock,
  Unlock,
} from "lucide-react";

export type FeatureCategory = "land" | "building" | "street" | "place";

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

const CATEGORY_COLORS: Record<FeatureCategory, string> = {
  land: "#dcfce7",
  building: "#3b82f6",
  street: "#f59e0b",
  place: "#ef4444",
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

  // Interactive Reference Overlay Refs (Image + Aspect-Locked 4 Corner Handles + Center Move Handle + Border)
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
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterCategory, setFilterCategory] = useState<
    FeatureCategory | "all"
  >("all");

  const [visibleLayers, setVisibleLayers] = useState<
    Record<FeatureCategory, boolean>
  >({
    land: true,
    building: true,
    street: true,
    place: true,
  });
  const [showJunctions, setShowJunctions] = useState(true);
  const [showBaseTiles, setShowBaseTiles] = useState(false);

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
      updatedFeatures.push({
        type: "Feature",
        properties: {
          id:
            props.id ||
            `feat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: props.name || "New Feature",
          category: props.category || activeCategory,
          description: props.description || "",
          fillColor:
            props.fillColor ||
            CATEGORY_COLORS[
              (props.category as FeatureCategory) || activeCategory
            ],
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
  }, [activeCategory, commitGeoJson, geoJson.features, visibleLayers]);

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
        const cat: FeatureCategory =
          feat.properties?.category ||
          (feat.geometry.type === "Point"
            ? "place"
            : feat.geometry.type === "LineString"
            ? "street"
            : "building");

        if (!visibleLayers[cat]) return;

        const id = feat.properties?.id || `feat-${index}`;
        const name = feat.properties?.name || `Untitled ${cat}`;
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
          style: () => {
            if (cat === "street") {
              return {
                color: isSelected ? "#ef4444" : fillColor,
                weight: isSelected ? 7 : 5,
                opacity: 0.95,
              };
            }
            if (cat === "land") {
              return {
                color: isSelected ? "#ef4444" : "#94a3b8",
                weight: isSelected ? 3 : 1.5,
                fillColor,
                fillOpacity: 0.85,
              };
            }
            return {
              color: isSelected ? "#ef4444" : "#1d4ed8",
              weight: isSelected ? 3 : 1.5,
              fillColor,
              fillOpacity: 0.65,
            };
          },
          pointToLayer: (_f, latlng) =>
            L.circleMarker(latlng, {
              radius: isSelected ? 9 : 7,
              color: "#ffffff",
              weight: 2,
              fillColor: isSelected ? "#f59e0b" : "#ef4444",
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

          subLayer.bindTooltip(`${name} (${cat})`, {
            permanent: false,
            direction: "top",
          });

          subLayer.on("click", (e: L.LeafletMouseEvent) => {
            L.DomEvent.stopPropagation(e);
            setSelectedId(id);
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
      const inferredCategory: FeatureCategory =
        e.shape === "Marker"
          ? "place"
          : e.shape === "Line"
          ? "street"
          : activeCategory === "land"
          ? "land"
          : "building";

      const newId = `${inferredCategory}-${Date.now()}`;
      layer.feature = {
        type: "Feature",
        properties: {
          id: newId,
          name: `New ${inferredCategory}`,
          category: inferredCategory,
          description: "",
          fillColor: CATEGORY_COLORS[inferredCategory],
          updatedAt: new Date().toISOString(),
        },
        geometry: layer.toGeoJSON().geometry,
      };

      editableGroup.addLayer(layer);
      setSelectedId(newId);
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

      const cornerIcon = (cursor: string) =>
        L.divIcon({
          className: "overlay-resize-handle",
          html: `<div style="width:14px;height:14px;background:#f59e0b;border:2px solid #ffffff;border-radius:3px;box-shadow:0 1px 4px rgba(0,0,0,0.6);cursor:${cursor};"></div>`,
          iconSize: [14, 14],
          iconAnchor: [7, 7],
        });

      const moveIcon = L.divIcon({
        className: "overlay-move-handle",
        html: `<div title="Drag to move overlay" style="width:26px;height:26px;background:#0f172a;border:2px solid #f59e0b;color:#f59e0b;border-radius:9999px;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.65);cursor:move;font-size:13px;font-weight:bold;">✥</div>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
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

      // Computes aspect-locked bounds relative to a fixed opposite anchor corner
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

      // NW dragged -> SE is fixed anchor
      nwMarker.on("drag", () => {
        const b = resizeFromAnchor(
          seMarker.getLatLng(),
          nwMarker.getLatLng(),
          1,
          -1
        );
        updateAllPositions(b);
      });

      // NE dragged -> SW is fixed anchor
      neMarker.on("drag", () => {
        const b = resizeFromAnchor(
          swMarker.getLatLng(),
          neMarker.getLatLng(),
          1,
          1
        );
        updateAllPositions(b);
      });

      // SE dragged -> NW is fixed anchor
      seMarker.on("drag", () => {
        const b = resizeFromAnchor(
          nwMarker.getLatLng(),
          seMarker.getLatLng(),
          -1,
          1
        );
        updateAllPositions(b);
      });

      // SW dragged -> NE is fixed anchor
      swMarker.on("drag", () => {
        const b = resizeFromAnchor(
          neMarker.getLatLng(),
          swMarker.getLatLng(),
          -1,
          -1
        );
        updateAllPositions(b);
      });

      // Center move handler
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
      notify("Trace image added — aspect-locked corners & ✥ move active");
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
    // @ts-ignore
    if (cat === "place") map.pm.enableDraw("Marker");
    // @ts-ignore
    else if (cat === "street") map.pm.enableDraw("Line");
    // @ts-ignore
    else map.pm.enableDraw("Polygon");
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

  return (
    <div className="flex h-screen w-full bg-slate-950 text-slate-100 overflow-hidden">
      <div className="relative flex-1 h-full bg-[#bae6fd]">
        <div ref={containerRef} className="h-full w-full z-0" />

        {/* Top Quick-Draw & Road Connectivity Toolbar */}
        <div className="absolute top-3 left-14 right-3 z-[1000] flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <div className="flex items-center gap-1.5 bg-slate-900/95 backdrop-blur border border-slate-700 p-1.5 rounded-xl shadow-xl pointer-events-auto">
            <button
              type="button"
              onClick={() => handleSelectDrawTool("street")}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition ${
                activeCategory === "street"
                  ? "bg-amber-500 text-slate-950"
                  : "hover:bg-slate-800 text-slate-200"
              }`}
            >
              <Route className="h-3.5 w-3.5" />
              Draw Road
            </button>
            <button
              type="button"
              onClick={() => handleSelectDrawTool("building")}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition ${
                activeCategory === "building"
                  ? "bg-blue-600 text-white"
                  : "hover:bg-slate-800 text-slate-200"
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              Draw Building
            </button>
            <button
              type="button"
              onClick={() => handleSelectDrawTool("land")}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition ${
                activeCategory === "land"
                  ? "bg-emerald-600 text-white"
                  : "hover:bg-slate-800 text-slate-200"
              }`}
            >
              <Mountain className="h-3.5 w-3.5" />
              Draw Land/Park
            </button>
            <button
              type="button"
              onClick={() => handleSelectDrawTool("place")}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition ${
                activeCategory === "place"
                  ? "bg-red-600 text-white"
                  : "hover:bg-slate-800 text-slate-200"
              }`}
            >
              <MapPin className="h-3.5 w-3.5" />
              Add Place
            </button>

            <div className="h-5 w-px bg-slate-700 mx-1" />

            <button
              type="button"
              onClick={handleSnapAndConnectRoads}
              className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold shadow transition"
              title="Weld road endpoints within 8m and split T-junction intersections"
            >
              <GitMerge className="h-3.5 w-3.5" />
              Snap & Connect Roads
            </button>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-900/95 backdrop-blur border border-slate-700 p-1.5 rounded-xl shadow-xl pointer-events-auto">
            <button
              type="button"
              onClick={handleUndo}
              disabled={historyIndex <= 0}
              className="p-1.5 rounded-lg hover:bg-slate-800 disabled:opacity-40"
              title="Undo"
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={historyIndex >= history.length - 1}
              className="p-1.5 rounded-lg hover:bg-slate-800 disabled:opacity-40"
              title="Redo"
            >
              <Redo2 className="h-4 w-4" />
            </button>

            <div className="h-5 w-px bg-slate-700 mx-1" />

            <label className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-xs cursor-pointer">
              <Upload className="h-3.5 w-3.5 text-slate-300" />
              <span>Import</span>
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
              className="flex items-center gap-1 bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold"
            >
              <Download className="h-3.5 w-3.5" />
              Export GeoJSON
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="flex items-center gap-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white px-3 py-1.5 rounded-lg text-xs font-semibold"
            >
              <Save className="h-3.5 w-3.5" />
              {isSaving ? "Saving..." : "Save"}
            </button>
          </div>
        </div>

        {/* Road Connectivity Legend */}
        <div className="absolute bottom-3 left-3 z-[1000] bg-slate-900/90 backdrop-blur border border-slate-700 px-3 py-2 rounded-lg text-[11px] flex items-center gap-4 shadow-lg">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 inline-block" />
            Connected Junction
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-orange-500 inline-block" />
            Endpoint / Dead-End
          </span>
          <button
            type="button"
            onClick={() => setShowJunctions((v) => !v)}
            className="text-blue-400 hover:underline font-medium"
          >
            {showJunctions ? "Hide Nodes" : "Show Nodes"}
          </button>
        </div>

        {statusMsg && (
          <div className="absolute bottom-14 left-1/2 -translate-x-1/2 z-[1000] bg-emerald-600 text-white px-4 py-2 rounded-full text-xs font-medium shadow-xl flex items-center gap-1.5">
            <Check className="h-4 w-4" />
            {statusMsg}
          </div>
        )}
      </div>

      {/* Right GIS Inspector & Layer Panel */}
      <aside className="w-80 bg-slate-900 border-l border-slate-800 flex flex-col h-full">
        <div className="p-3 border-b border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5" />
              Map Layers
            </h2>
            <button
              type="button"
              onClick={() => setShowBaseTiles((v) => !v)}
              className={`text-[11px] px-2 py-0.5 rounded border ${
                showBaseTiles
                  ? "bg-blue-600/20 border-blue-500 text-blue-300"
                  : "border-slate-700 text-slate-400"
              }`}
            >
              {showBaseTiles ? "OSM Ref: ON" : "OSM Ref: OFF"}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {(["land", "building", "street", "place"] as FeatureCategory[]).map(
              (cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() =>
                    setVisibleLayers((prev) => ({ ...prev, [cat]: !prev[cat] }))
                  }
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs border transition ${
                    visibleLayers[cat]
                      ? "bg-slate-800 border-slate-700 text-slate-100"
                      : "bg-slate-950 border-slate-800 text-slate-500"
                  }`}
                >
                  <span className="capitalize flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: CATEGORY_COLORS[cat] }}
                    />
                    {cat}s
                  </span>
                  {visibleLayers[cat] ? (
                    <Eye className="h-3.5 w-3.5 text-slate-400" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5 text-slate-600" />
                  )}
                </button>
              )
            )}
          </div>

          {/* Tracing Image Overlay Controls */}
          <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 rounded-lg cursor-pointer">
                <ImageIcon className="h-3.5 w-3.5 text-amber-400" />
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
                    className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border transition ${
                      overlayLocked
                        ? "bg-amber-500/20 border-amber-500/50 text-amber-300"
                        : "bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700"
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
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-red-950/60 text-slate-400 hover:text-red-400 border border-slate-700"
                    title="Remove Trace Image"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            {hasOverlay && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>Overlay Opacity</span>
                  <span className="font-mono text-slate-200">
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
                  className="w-full accent-amber-500 cursor-pointer"
                />
                <p className="text-[10px] text-slate-500">
                  {overlayLocked
                    ? "Overlay is locked so you can draw cleanly on top."
                    : "Drag amber corners to resize (ratio locked), ✥ to move."}
                </p>
              </div>
            )}
          </div>
        </div>

        {selectedFeature ? (
          <div className="p-3 bg-slate-800/70 border-b border-slate-700 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-amber-400">
                Edit Selected Feature
              </span>
              <button
                type="button"
                onClick={deleteSelectedFeature}
                className="text-red-400 hover:text-red-300 p-1 rounded hover:bg-slate-800"
                title="Delete Feature"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="text-[11px] text-slate-400 block mb-1">
                Name / Label
              </label>
              <input
                type="text"
                value={selectedFeature.properties?.name || ""}
                onChange={(e) => updateSelectedProperty("name", e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-blue-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">
                  Category
                </label>
                <select
                  value={selectedFeature.properties?.category || "building"}
                  onChange={(e) =>
                    updateSelectedProperty("category", e.target.value)
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white outline-none"
                >
                  <option value="street">Street</option>
                  <option value="building">Building</option>
                  <option value="land">Land / Park</option>
                  <option value="place">Place / POI</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">
                  Color
                </label>
                <input
                  type="color"
                  value={selectedFeature.properties?.fillColor || "#3b82f6"}
                  onChange={(e) =>
                    updateSelectedProperty("fillColor", e.target.value)
                  }
                  className="w-full h-8 bg-slate-950 border border-slate-700 rounded-lg cursor-pointer"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] text-slate-400 block mb-1">
                Description
              </label>
              <input
                type="text"
                value={selectedFeature.properties?.description || ""}
                onChange={(e) =>
                  updateSelectedProperty("description", e.target.value)
                }
                placeholder="Optional info shown on click..."
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-blue-500"
              />
            </div>
          </div>
        ) : (
          <div className="p-3 bg-slate-900/50 border-b border-slate-800 text-[11px] text-slate-400 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-slate-500 shrink-0" />
            <span>
              Click any road, building, or pin on the map to edit its name or
              drag vertices.
            </span>
          </div>
        )}

        <div className="p-3 border-b border-slate-800 space-y-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-500 absolute left-2.5 top-2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={`Search ${geoJson.features.length} features...`}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-slate-600"
            />
          </div>
          <div className="flex gap-1 overflow-x-auto pb-0.5">
            {(["all", "street", "place", "building", "land"] as const).map(
              (tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilterCategory(tab)}
                  className={`px-2 py-0.5 rounded text-[11px] capitalize ${
                    filterCategory === tab
                      ? "bg-blue-600 text-white"
                      : "bg-slate-800 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {tab}
                </button>
              )
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-800/60">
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
                className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-slate-800/70 transition ${
                  active ? "bg-blue-950/60 border-l-2 border-blue-500" : ""
                }`}
              >
                <div className="truncate pr-2">
                  <p className="font-medium text-slate-200 truncate">
                    {feat.properties?.name || "Unnamed"}
                  </p>
                  <span className="text-[10px] uppercase text-slate-500">
                    {cat}
                  </span>
                </div>
                <Crosshair className="h-3.5 w-3.5 text-slate-500 shrink-0" />
              </button>
            );
          })}
        </div>
      </aside>
    </div>
  );
}