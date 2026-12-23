import { NextRequest, NextResponse } from "next/server";
import {
  getMapFeatureCollection,
  saveMapFeatureCollection,
  type GeoJsonFeatureCollection,
} from "@/lib/mapFeatures";

const EMPTY_COLLECTION: GeoJsonFeatureCollection = {
  type: "FeatureCollection",
  features: [],
};

export async function GET() {
  try {
    const collection = await getMapFeatureCollection();
    console.log(collection.features[4])
    return NextResponse.json(collection);
  } catch (error) {
    console.error("Failed to read map features from database:", error);
    return NextResponse.json(EMPTY_COLLECTION, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as GeoJsonFeatureCollection;
    if (body?.type !== "FeatureCollection" || !Array.isArray(body?.features)) {
      return NextResponse.json(
        { error: "Invalid GeoJSON FeatureCollection payload." },
        { status: 400 },
      );
    }

    const count = await saveMapFeatureCollection(body);

    return NextResponse.json({
      saved: true,
      count,
    });
  } catch (error) {
    console.error("Failed to save map features to database:", error);
    return NextResponse.json(
      { error: "Failed to save map data." },
      { status: 500 },
    );
  }
}
