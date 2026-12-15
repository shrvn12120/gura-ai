import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";

const DATA_DIR = path.join(process.cwd(), "src", "data");
const DATA_FILE = path.join(DATA_DIR, "custom-map.geojson");

const EMPTY_COLLECTION = {
  type: "FeatureCollection",
  features: [],
};

async function ensureDataFile() {
  try {
    await fs.access(DATA_FILE);
  } catch {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(DATA_FILE, JSON.stringify(EMPTY_COLLECTION, null, 2), "utf-8");
  }
}

export async function GET() {
  try {
    await ensureDataFile();
    const raw = await fs.readFile(DATA_FILE, "utf-8");
    return NextResponse.json(JSON.parse(raw));
  } catch (error) {
    console.error("Failed to read custom map GeoJSON:", error);
    return NextResponse.json(EMPTY_COLLECTION, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  // Block file-system writes in production builds
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { error: "Map editing is disabled in production." },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    if (body?.type !== "FeatureCollection" || !Array.isArray(body?.features)) {
      return NextResponse.json(
        { error: "Invalid GeoJSON FeatureCollection payload." },
        { status: 400 }
      );
    }

    await ensureDataFile();
    await fs.writeFile(DATA_FILE, JSON.stringify(body, null, 2), "utf-8");

    return NextResponse.json({
      saved: true,
      count: body.features.length,
    });
  } catch (error) {
    console.error("Failed to save custom map GeoJSON:", error);
    return NextResponse.json({ error: "Failed to save map data." }, { status: 500 });
  }
}