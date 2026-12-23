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
    return NextResponse.json(collection, {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    console.error("Failed to read map features from database:", error);
    const pgError = error as {
      message?: string;
      code?: string;
      detail?: string;
      where?: string;
    };
    return NextResponse.json(
      {
        ...EMPTY_COLLECTION,
        error: pgError?.message ?? String(error),
        code: pgError?.code,
        detail: pgError?.detail,
        where: pgError?.where,
      },
      {
        status: 500,
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      },
    );
  }
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Malformed JSON request body." },
      { status: 400 },
    );
  }

  const payload = body as Partial<GeoJsonFeatureCollection>;
  if (
    payload?.type !== "FeatureCollection" ||
    !Array.isArray(payload.features) ||
    payload.features.some(
      (f) =>
        !f ||
        f.type !== "Feature" ||
        !f.geometry ||
        typeof f.geometry.type !== "string",
    )
  ) {
    return NextResponse.json(
      { error: "Invalid GeoJSON FeatureCollection payload." },
      { status: 400 },
    );
  }

  try {
    const count = await saveMapFeatureCollection(
      payload as GeoJsonFeatureCollection,
    );

    return NextResponse.json({
      saved: true,
      count,
    });
  } catch (error) {
    console.error("Failed to save map features to database:", error);
    return NextResponse.json(
      {
        error: "Failed to save map data.",
        ...(process.env.NODE_ENV !== "production" && error instanceof Error
          ? { details: error.message }
          : {}),
      },
      { status: 500 },
    );
  }
}