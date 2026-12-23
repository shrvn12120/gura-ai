import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  getListingMapLinkData,
  setListingMapLink,
} from "@/lib/mapFeatures";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(_req: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;

    const listingRes = await db.query<{ id: string }>(
      `SELECT id FROM listings WHERE id = $1 LIMIT 1`,
      [id],
    );
    if (listingRes.rows.length === 0) {
      return NextResponse.json(
        { error: "Listing not found" },
        { status: 404 },
      );
    }

    const data = await getListingMapLinkData(id);
    return NextResponse.json(data);
  } catch (error: unknown) {
    console.error("Failed to fetch listing map link:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load map link" },
      { status: 500 },
    );
  }
}

export async function PUT(req: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;

    const listingRes = await db.query<{ id: string }>(
      `SELECT id FROM listings WHERE id = $1 LIMIT 1`,
      [id],
    );
    if (listingRes.rows.length === 0) {
      return NextResponse.json(
        { error: "Listing not found" },
        { status: 404 },
      );
    }

    const body = (await req.json()) as { featureId?: string | null };
    const featureId =
      typeof body.featureId === "string" && body.featureId.trim()
        ? body.featureId.trim()
        : null;

    const result = await setListingMapLink(id, featureId);
    return NextResponse.json(result);
  } catch (error: unknown) {
    console.error("Failed to update listing map link:", error);
    const message =
      error instanceof Error ? error.message : "Failed to update map link";
    const status = message === "Map feature not found" ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
