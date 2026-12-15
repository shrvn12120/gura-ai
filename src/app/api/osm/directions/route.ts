import { NextRequest, NextResponse } from "next/server";

const NOMINATIM_URL = "https://nominatim.openstreetmap.org";
const OSRM_URL = "https://router.project-osrm.org";
const HEADERS = {
  "User-Agent": "NextJS-OSM-ADK/1.0",
  "Accept-Language": "en",
};

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const action = searchParams.get("action");

  try {
    // 1. Search places via Nominatim
    if (action === "search") {
      const q = searchParams.get("q") || "";
      if (q.trim().length < 2) return NextResponse.json([]);

      const res = await fetch(
        `${NOMINATIM_URL}/search?q=${encodeURIComponent(q)}&format=json&limit=5`,
        { headers: HEADERS }
      );
      const data = await res.json();
      return NextResponse.json(data);
    }

    // 2. Reverse geocode lat/lng to address
    if (action === "reverse") {
      const lat = searchParams.get("lat");
      const lng = searchParams.get("lng");
      const res = await fetch(
        `${NOMINATIM_URL}/reverse?lat=${lat}&lon=${lng}&format=json`,
        { headers: HEADERS }
      );
      const data = await res.json();
      return NextResponse.json({
        address: data.display_name || `${lat}, ${lng}`,
      });
    }

    // 3. Turn-by-turn routing via OSRM
    if (action === "route") {
      const origin = searchParams.get("origin"); // "lng,lat"
      const destination = searchParams.get("destination"); // "lng,lat"
      const mode = searchParams.get("mode") || "driving";

      const profileMap: Record<string, string> = {
        driving: "driving",
        walking: "foot",
        cycling: "bike",
      };
      const profile = profileMap[mode] || "driving";

      const res = await fetch(
        `${OSRM_URL}/route/v1/${profile}/${origin};${destination}?overview=full&geometries=geojson&steps=true`,
        { headers: HEADERS }
      );
      const data = await res.json();

      if (data.code !== "Ok" || !data.routes?.length) {
        return NextResponse.json({ error: "No route found." }, { status: 404 });
      }

      const route = data.routes[0];
      const coordinates = route.geometry.coordinates.map(
        ([lng, lat]: [number, number]) => [lat, lng]
      );

      const steps = route.legs.flatMap((leg: any) =>
        leg.steps.map((step: any) => {
          const type = step.maneuver?.type || "continue";
          const mod = step.maneuver?.modifier ? ` ${step.maneuver.modifier}` : "";
          const road = step.name ? ` onto ${step.name}` : "";
          return {
            instruction:
              type === "arrive"
                ? "Arrive at destination"
                : `${type.charAt(0).toUpperCase() + type.slice(1)}${mod}${road}`,
            distance: step.distance,
            duration: step.duration,
          };
        })
      );

      return NextResponse.json({
        distanceMeters: route.distance,
        durationSeconds: route.duration,
        coordinates,
        steps,
      });
    }

    return NextResponse.json({ error: "Invalid action parameter." }, { status: 400 });
  } catch (error) {
    console.error("OSM API route error:", error);
    return NextResponse.json({ error: "Upstream map service error." }, { status: 500 });
  }
}