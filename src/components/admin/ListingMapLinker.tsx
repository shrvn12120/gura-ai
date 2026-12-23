"use client";

import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  MapPin,
  Link2,
  Unlink,
  ExternalLink,
  Search,
  Loader2,
  CheckCircle2,
} from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface LinkableFeature {
  id: string;
  name: string;
  category: string;
  description: string;
  listingId: string | null;
  linkedListingTitle: string | null;
  center: { lat: number; lng: number } | null;
}

interface ListingMapLinkerProps {
  listingId: string;
  listingTitle: string;
}

export default function ListingMapLinker({
  listingId,
  listingTitle,
}: ListingMapLinkerProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [linkedFeatureId, setLinkedFeatureId] = useState<string | null>(null);
  const [selectedFeatureId, setSelectedFeatureId] = useState<string>("");
  const [features, setFeatures] = useState<LinkableFeature[]>([]);
  const [search, setSearch] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setLoading(true);
        const res = await fetch(`/api/listings/${listingId}/map-link`, {
          cache: "no-store",
        });
        if (!res.ok) {
          throw new Error("Failed to load map features");
        }
        const data = (await res.json()) as {
          linkedFeatureId: string | null;
          features: LinkableFeature[];
        };
        if (cancelled) return;
        setLinkedFeatureId(data.linkedFeatureId);
        setSelectedFeatureId(data.linkedFeatureId ?? "");
        setFeatures(data.features ?? []);
      } catch (error) {
        console.error(error);
        if (!cancelled) {
          toast.error("Could not load map features.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [listingId]);

  const linkedFeature = useMemo(
    () => features.find((f) => f.id === linkedFeatureId) ?? null,
    [features, linkedFeatureId],
  );

  const filteredFeatures = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return features;
    return features.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q) ||
        f.id.toLowerCase().includes(q),
    );
  }, [features, search]);

  async function handleSaveLink(targetFeatureId: string | null) {
    try {
      setSaving(true);
      const res = await fetch(`/api/listings/${listingId}/map-link`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ featureId: targetFeatureId }),
      });

      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || "Failed to update map link");
      }

      const result = (await res.json()) as { linkedFeatureId: string | null };
      setLinkedFeatureId(result.linkedFeatureId);
      setSelectedFeatureId(result.linkedFeatureId ?? "");

      setFeatures((prev) =>
        prev.map((f) => {
          if (f.id === result.linkedFeatureId) {
            return {
              ...f,
              listingId,
              linkedListingTitle: listingTitle,
            };
          }
          if (f.listingId === listingId) {
            return {
              ...f,
              listingId: null,
              linkedListingTitle: null,
            };
          }
          return f;
        }),
      );

      toast.success(
        result.linkedFeatureId
          ? "Listing linked to map feature."
          : "Listing unlinked from map.",
      );
    } catch (error) {
      console.error(error);
      toast.error(
        error instanceof Error ? error.message : "Failed to update map link",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 pb-10">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <MapPin className="h-4 w-4 text-primary" />
            Map Feature Link
          </CardTitle>
          <CardDescription>
            Link this listing to a building, place, or land feature on the
            custom Guraidhoo map so users can view its full details when tapping
            it on the map.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {loading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading map features...
            </div>
          ) : (
            <>
              {/* Current link status */}
              {linkedFeature ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/40 p-3.5">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      <span>{linkedFeature.name}</span>
                      <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-secondary text-secondary-foreground">
                        {linkedFeature.category}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground font-mono">
                      ID: {linkedFeature.id}
                      {linkedFeature.center
                        ? ` • ${linkedFeature.center.lat.toFixed(5)}, ${linkedFeature.center.lng.toFixed(5)}`
                        : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {linkedFeature.center && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        asChild
                      >
                        <a
                          href={`/dev/user?q=${encodeURIComponent(
                            `${linkedFeature.center.lat},${linkedFeature.center.lng}`,
                          )}&label=${encodeURIComponent(listingTitle)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                          View on Map
                        </a>
                      </Button>
                    )}

                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={saving}
                      onClick={() => handleSaveLink(null)}
                    >
                      <Unlink className="h-3.5 w-3.5 mr-1.5" />
                      Unlink
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed p-3.5 text-xs text-muted-foreground">
                  Not linked to any map feature yet. Select a feature below to
                  link it.
                </div>
              )}

              {/* Search & Select */}
              <div className="space-y-2">
                <div className="relative">
                  <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter map buildings, places, or land zones..."
                    className="pl-9"
                  />
                </div>

                <div className="max-h-56 overflow-y-auto rounded-xl border divide-y">
                  {filteredFeatures.length === 0 ? (
                    <p className="p-3 text-xs text-muted-foreground">
                      No matching map features found.
                    </p>
                  ) : (
                    filteredFeatures.map((feat) => {
                      const isSelected = selectedFeatureId === feat.id;
                      const isLinkedElsewhere =
                        Boolean(feat.listingId) && feat.listingId !== listingId;

                      return (
                        <button
                          key={feat.id}
                          type="button"
                          onClick={() => setSelectedFeatureId(feat.id)}
                          className={`w-full text-left px-3 py-2.5 text-xs flex items-center justify-between gap-2 transition-colors ${
                            isSelected
                              ? "bg-primary/10 font-medium"
                              : "hover:bg-muted/50"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate font-medium">
                                {feat.name}
                              </span>
                              <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0">
                                {feat.category}
                              </span>
                            </div>
                            {isLinkedElsewhere && (
                              <span className="text-[11px] text-amber-600 dark:text-amber-400">
                                Currently linked to: {feat.linkedListingTitle}
                              </span>
                            )}
                          </div>

                          {isSelected && (
                            <span className="text-[11px] font-semibold text-primary shrink-0">
                              Selected
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="flex justify-end">
                <Button
                  type="button"
                  disabled={
                    saving ||
                    !selectedFeatureId ||
                    selectedFeatureId === linkedFeatureId
                  }
                  onClick={() => handleSaveLink(selectedFeatureId)}
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                  ) : (
                    <Link2 className="h-4 w-4 mr-1.5" />
                  )}
                  Link Selected Feature
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
