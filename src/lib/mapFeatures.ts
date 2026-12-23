import fs from "fs/promises";
import path from "path";
import { db } from "@/lib/db";

const DATA_FILE = path.join(
  process.cwd(),
  "src",
  "data",
  "custom-map.geojson",
);

export interface LinkedListingInfo {
  id: string;
  title: string;
  slug: string;
  category: string;
  subcategory: string;
  description: string;
  contact_info: {
    address?: string;
    phone?: string;
    email?: string;
    whatsapp?: string;
    socials?: { name: string; link: string }[];
    coordinates?: { lat?: string | number; lng?: string | number };
  };
  images: { id?: string; url: string; alt?: string }[];
  metadata: Record<string, unknown>;
}

export interface GeoJsonFeature {
  type: "Feature";
  properties: Record<string, unknown>;
  geometry: GeoJSON.Geometry;
}

export interface GeoJsonFeatureCollection {
  type: "FeatureCollection";
  features: GeoJsonFeature[];
}

let schemaInitialized = false;

export async function ensureMapFeaturesTable(): Promise<void> {
  if (schemaInitialized) return;

  const { rows } = await db.query<{ exists: string | null }>(
    `SELECT to_regclass('public.map_features') AS exists;`,
  );

  if (rows[0]?.exists) {
    schemaInitialized = true;
    return;
  }

  await db.query(`
    CREATE TABLE IF NOT EXISTS public.map_features (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'building',
      description TEXT NOT NULL DEFAULT '',
      fill_color TEXT,
      properties JSONB NOT NULL DEFAULT '{}'::jsonb,
      geometry JSONB NOT NULL,
      listing_id UUID REFERENCES public.listings(id) ON DELETE SET NULL ON UPDATE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_map_features_listing_id
      ON public.map_features (listing_id)
      WHERE listing_id IS NOT NULL;

    CREATE INDEX IF NOT EXISTS idx_map_features_category
      ON public.map_features (category);

    CREATE INDEX IF NOT EXISTS idx_map_features_created_at
      ON public.map_features (created_at ASC, id ASC);
  `);

  schemaInitialized = true;
}

async function seedFromGeoJsonIfEmpty(): Promise<void> {
  await ensureMapFeaturesTable();

  const countRes = await db.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM map_features`,
  );
  if (Number(countRes.rows[0]?.count ?? 0) > 0) {
    return;
  }

  try {
    const raw = await fs.readFile(DATA_FILE, "utf-8");
    const parsed = JSON.parse(raw) as GeoJsonFeatureCollection;
    if (
      parsed?.type === "FeatureCollection" &&
      Array.isArray(parsed.features) &&
      parsed.features.length > 0
    ) {
      await saveMapFeatureCollection(parsed);
    }
  } catch (error) {
    console.warn("No seed custom-map.geojson found or failed to seed:", error);
  }
}

export async function getMapFeatureCollection(): Promise<GeoJsonFeatureCollection> {
  await seedFromGeoJsonIfEmpty();

  const res = await db.query<{
    id: string;
    name: string;
    category: string;
    description: string;
    fill_color: string | null;
    properties: Record<string, unknown>;
    geometry: GeoJSON.Geometry;
    listing_id: string | null;
    listing_title: string | null;
    listing_slug: string | null;
    listing_category: string | null;
    listing_subcategory: string | null;
    listing_description: string | null;
    listing_contact_info: LinkedListingInfo["contact_info"] | null;
    listing_images: LinkedListingInfo["images"] | null;
    listing_metadata: Record<string, unknown> | null;
    listing_active: boolean | null;
  }>(`
    SELECT
      mf.id,
      mf.name,
      mf.category,
      mf.description,
      mf.fill_color,
      mf.properties,
      mf.geometry,
      mf.listing_id,
      l.title AS listing_title,
      l.slug AS listing_slug,
      l.category AS listing_category,
      l.subcategory AS listing_subcategory,
      l.description AS listing_description,
      l.contact_info AS listing_contact_info,
      l.images AS listing_images,
      l.metadata AS listing_metadata,
      l.active AS listing_active
    FROM map_features mf
    LEFT JOIN listings l ON l.id = mf.listing_id
    ORDER BY mf.created_at ASC, mf.id ASC
  `);

  const features: GeoJsonFeature[] = res.rows.map((row) => {
    const baseProps: Record<string, unknown> = {
      ...(row.properties ?? {}),
      id: row.id,
      name: row.name,
      category: row.category,
      description: row.description,
      ...(row.fill_color ? { fillColor: row.fill_color } : {}),
    };

    if (row.listing_id && row.listing_title) {
      const listingInfo: LinkedListingInfo = {
        id: row.listing_id,
        title: row.listing_title,
        slug: row.listing_slug ?? "",
        category: row.listing_category ?? "",
        subcategory: row.listing_subcategory ?? "",
        description: row.listing_description ?? "",
        contact_info: row.listing_contact_info ?? {},
        images: Array.isArray(row.listing_images) ? row.listing_images : [],
        metadata: row.listing_metadata ?? {},
      };
      baseProps.listingId = row.listing_id;
      baseProps.listing = listingInfo;
      baseProps.name = row.name?.trim() || row.listing_title;
    } else {
      delete baseProps.listingId;
      delete baseProps.listing;
    }

    return {
      type: "Feature",
      properties: baseProps,
      geometry: row.geometry,
    };
  });

  return {
    type: "FeatureCollection",
    features,
  };
}

export async function saveMapFeatureCollection(
  collection: GeoJsonFeatureCollection,
): Promise<number> {
  await ensureMapFeaturesTable();

  const client = await db.connect();
  try {
    await client.query("BEGIN");

    const seenIds = new Set<string>();
    const ids: string[] = [];
    const names: string[] = [];
    const categories: string[] = [];
    const descriptions: string[] = [];
    const fillColors: (string | null)[] = [];
    const propertiesList: string[] = [];
    const geometries: string[] = [];

    for (let i = 0; i < collection.features.length; i++) {
      const feat = collection.features[i];
      const props = { ...(feat.properties ?? {}) };
      let id =
        typeof props.id === "string" && props.id.trim()
          ? props.id.trim()
          : `feature-${Date.now()}-${i}`;

      if (seenIds.has(id)) {
        id = `${id}-${i}`;
      }
      seenIds.add(id);

      const name = typeof props.name === "string" ? props.name : "";
      const category =
        typeof props.category === "string" && props.category.trim()
          ? props.category.trim()
          : "building";
      const description =
        typeof props.description === "string" ? props.description : "";
      const fillColor =
        typeof props.fillColor === "string" ? props.fillColor : null;

      // Strip derived listing payload before storing raw properties
      delete props.listing;
      delete props.listingId;
      props.id = id;

      ids.push(id);
      names.push(name);
      categories.push(category);
      descriptions.push(description);
      fillColors.push(fillColor);
      propertiesList.push(JSON.stringify(props));
      geometries.push(JSON.stringify(feat.geometry));
    }

    if (ids.length > 0) {
      await client.query(
        `
        INSERT INTO map_features (
          id,
          name,
          category,
          description,
          fill_color,
          properties,
          geometry,
          updated_at
        )
        SELECT
          t.id,
          t.name,
          t.category,
          t.description,
          t.fill_color,
          t.properties,
          t.geometry,
          NOW()
        FROM UNNEST(
          $1::text[],
          $2::text[],
          $3::text[],
          $4::text[],
          $5::text[],
          $6::jsonb[],
          $7::jsonb[]
        ) AS t(id, name, category, description, fill_color, properties, geometry)
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          category = EXCLUDED.category,
          description = EXCLUDED.description,
          fill_color = EXCLUDED.fill_color,
          properties = EXCLUDED.properties,
          geometry = EXCLUDED.geometry,
          updated_at = NOW()
        `,
        [
          ids,
          names,
          categories,
          descriptions,
          fillColors,
          propertiesList,
          geometries,
        ],
      );

      await client.query(
        `DELETE FROM map_features WHERE NOT (id = ANY($1::text[]))`,
        [ids],
      );
    } else {
      await client.query(`DELETE FROM map_features`);
    }

    await client.query("COMMIT");
    return ids.length;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

function getGeometryCenter(
  geometry: GeoJSON.Geometry,
): { lat: number; lng: number } | null {
  const points: [number, number][] = [];

  const collect = (coords: unknown) => {
    if (!Array.isArray(coords)) return;
    if (
      coords.length >= 2 &&
      typeof coords[0] === "number" &&
      typeof coords[1] === "number"
    ) {
      points.push([coords[1], coords[0]]);
      return;
    }
    for (const item of coords) {
      collect(item);
    }
  };

  if ("coordinates" in geometry) {
    collect(geometry.coordinates);
  }

  if (points.length === 0) return null;

  let sumLat = 0;
  let sumLng = 0;
  for (const [lat, lng] of points) {
    sumLat += lat;
    sumLng += lng;
  }
  return {
    lat: sumLat / points.length,
    lng: sumLng / points.length,
  };
}

export interface LinkableMapFeature {
  id: string;
  name: string;
  category: string;
  description: string;
  listingId: string | null;
  linkedListingTitle: string | null;
  center: { lat: number; lng: number } | null;
}

export async function getListingMapLinkData(listingId: string): Promise<{
  linkedFeatureId: string | null;
  features: LinkableMapFeature[];
}> {
  await seedFromGeoJsonIfEmpty();

  const res = await db.query<{
    id: string;
    name: string;
    category: string;
    description: string;
    geometry: GeoJSON.Geometry;
    listing_id: string | null;
    linked_listing_title: string | null;
  }>(`
    SELECT
      mf.id,
      mf.name,
      mf.category,
      mf.description,
      mf.geometry,
      mf.listing_id,
      l.title AS linked_listing_title
    FROM map_features mf
    LEFT JOIN listings l ON l.id = mf.listing_id
    WHERE mf.category IN ('building', 'place', 'land')
    ORDER BY
      CASE WHEN mf.name = '' THEN 1 ELSE 0 END,
      mf.name ASC,
      mf.category ASC
  `);

  let linkedFeatureId: string | null = null;
  const features: LinkableMapFeature[] = res.rows.map((row) => {
    if (row.listing_id === listingId) {
      linkedFeatureId = row.id;
    }
    return {
      id: row.id,
      name: row.name || `Unnamed ${row.category}`,
      category: row.category,
      description: row.description,
      listingId: row.listing_id,
      linkedListingTitle: row.linked_listing_title,
      center: getGeometryCenter(row.geometry),
    };
  });

  return { linkedFeatureId, features };
}

export async function setListingMapLink(
  listingId: string,
  featureId: string | null,
): Promise<{
  linkedFeatureId: string | null;
  center: { lat: number; lng: number } | null;
}> {
  await ensureMapFeaturesTable();

  const client = await db.connect();
  try {
    await client.query("BEGIN");

    // Clear any previous feature linked to this listing
    await client.query(
      `UPDATE map_features SET listing_id = NULL, updated_at = NOW() WHERE listing_id = $1::uuid`,
      [listingId],
    );

    let center: { lat: number; lng: number } | null = null;

    if (featureId) {
      const updateRes = await client.query<{ geometry: GeoJSON.Geometry }>(
        `
        UPDATE map_features
        SET listing_id = $1::uuid, updated_at = NOW()
        WHERE id = $2
        RETURNING geometry
        `,
        [listingId, featureId],
      );

      if (updateRes.rows.length === 0) {
        throw new Error("Map feature not found");
      }

      center = getGeometryCenter(updateRes.rows[0].geometry);
    }

    await client.query("COMMIT");
    return { linkedFeatureId: featureId, center };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}