"use client";

import { ChevronDown, ChevronUp, Search } from "lucide-react";
import React, { useMemo, useState } from "react";
import { formatSigned } from "@/lib/qaEngine";
import { formatRegionId } from "@/lib/regions";
import type { CompareResponse } from "@/types/comparison";

interface RegionalDeltasPanelProps {
  comparison: CompareResponse;
}

type HemiFilter = "ALL" | "L" | "R";
type SortMode = "abs" | "pos" | "neg";

export function RegionalDeltasPanel({ comparison }: RegionalDeltasPanelProps) {
  const [hemi, setHemi] = useState<HemiFilter>("ALL");
  const [sortMode, setSortMode] = useState<SortMode>("abs");
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const regionMeans = useMemo(() => {
    const mapA = new Map(comparison.design_a.regions.map((r) => [r.id, r.mean]));
    const mapB = new Map(comparison.design_b.regions.map((r) => [r.id, r.mean]));
    return { mapA, mapB };
  }, [comparison]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = Object.entries(comparison.difference.signed_region_deltas).map(
      ([id, delta]) => {
        const info = formatRegionId(id);
        return {
          ...info,
          delta,
          meanA: regionMeans.mapA.get(id),
          meanB: regionMeans.mapB.get(id),
        };
      },
    );

    const filtered = list.filter((item) => {
      if (hemi !== "ALL" && item.hemisphere !== hemi) return false;
      if (!q) return true;
      return (
        item.id.toLowerCase().includes(q) ||
        item.anatomicalName.toLowerCase().includes(q) ||
        item.lobe.toLowerCase().includes(q)
      );
    });

    filtered.sort((a, b) => {
      if (sortMode === "pos") return b.delta - a.delta;
      if (sortMode === "neg") return a.delta - b.delta;
      return Math.abs(b.delta) - Math.abs(a.delta);
    });

    return filtered;
  }, [comparison.difference.signed_region_deltas, hemi, query, regionMeans, sortMode]);

  const visibleRows = showAll ? rows : rows.slice(0, 8);

  return (
    <section
      aria-label="Regional Cortical Surface Differences"
      className="rounded-xl border border-[#f2efe9]/10 bg-[#111318] p-4"
    >
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-[#f2efe9]">
            Regional Cortical Differences
          </h2>
          <p className="text-xs text-[#a8a49c]">
            Hemisphere-specific Destrieux surface deltas (L: / R:)
          </p>
        </div>
        <span className="font-mono text-[10px] text-[#706d66]">
          {rows.length} MATCHING REGIONS
        </span>
      </div>

      {/* Filters */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="Hemisphere filter"
          className="inline-flex rounded-md border border-[#f2efe9]/12 bg-[#0b0d11] p-0.5 text-[11px]"
        >
          {(["ALL", "L", "R"] as const).map((h) => (
            <button
              key={h}
              type="button"
              aria-pressed={hemi === h}
              onClick={() => setHemi(h)}
              className={`rounded px-2 py-1 font-mono transition-colors ${
                hemi === h
                  ? "bg-[#1c2029] text-[#f2efe9]"
                  : "text-[#a8a49c] hover:text-[#f2efe9]"
              }`}
            >
              {h === "ALL" ? "All" : `${h}:`}
            </button>
          ))}
        </div>

        <select
          aria-label="Sort cortical regions"
          value={sortMode}
          onChange={(e) => setSortMode(e.target.value as SortMode)}
          className="rounded-md border border-[#f2efe9]/12 bg-[#0b0d11] px-2 py-1 text-[11px] text-[#f2efe9]"
        >
          <option value="abs">Sort: Largest |Δ|</option>
          <option value="pos">Sort: Favors A (+)</option>
          <option value="neg">Sort: Favors B (−)</option>
        </select>

        <div className="relative min-w-[140px] flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#706d66]"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Filter cortical regions by name or atlas key"
            placeholder="Filter gyrus / lobe…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full rounded-md border border-[#f2efe9]/12 bg-[#0b0d11] py-1 pr-2.5 pl-8 text-xs text-[#f2efe9] placeholder:text-[#706d66]"
          />
        </div>
      </div>

      {visibleRows.length === 0 ? (
        <p className="rounded-lg border border-[#f2efe9]/8 bg-[#0d0f13] p-3 text-xs text-[#a8a49c]">
          No cortical regions match this filter.
        </p>
      ) : (
        <ul className="space-y-1.5">
          {visibleRows.map((row) => {
            const expanded = expandedId === row.id;
            const isPos = row.delta >= 0;
            const barWidth = Math.min(100, Math.abs(row.delta) * 100);

            return (
              <li
                key={row.id}
                className="rounded-lg border border-[#f2efe9]/8 bg-[#0d0f13]"
              >
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setExpandedId(expanded ? null : row.id)}
                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-[#151922]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="rounded border border-[#f2efe9]/12 px-1.5 py-0.5 font-mono text-[10px] text-[#a8a49c]">
                        {row.hemisphere}:
                      </span>
                      <span className="truncate text-xs font-medium text-[#f2efe9]">
                        {row.anatomicalName}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="truncate font-mono text-[10px] text-[#706d66]">
                        {row.id} · {row.lobe}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5">
                    <div className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-[#1a1e26] sm:block">
                      <div
                        className={`h-full ${isPos ? "bg-[#4fd1c5]" : "bg-[#f6876c]"}`}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                    <span
                      className={`w-14 text-right font-mono text-xs font-semibold tabular-nums ${
                        Math.abs(row.delta) < 0.005
                          ? "text-[#a8a49c]"
                          : isPos
                            ? "text-[#4fd1c5]"
                            : "text-[#f6876c]"
                      }`}
                    >
                      {formatSigned(row.delta)}
                    </span>
                    {expanded ? (
                      <ChevronUp className="h-3.5 w-3.5 text-[#706d66]" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 text-[#706d66]" aria-hidden="true" />
                    )}
                  </div>
                </button>

                {expanded && (
                  <div className="border-t border-[#f2efe9]/8 px-3 py-2.5 text-xs text-[#a8a49c]">
                    <p className="leading-relaxed">{row.corticalContext}</p>
                    <div className="mt-2 flex flex-wrap gap-4 font-mono text-[11px] text-[#f2efe9]">
                      <span>
                        Design A mean:{" "}
                        {row.meanA !== undefined ? row.meanA.toFixed(3) : "n/a"}
                      </span>
                      <span>
                        Design B mean:{" "}
                        {row.meanB !== undefined ? row.meanB.toFixed(3) : "n/a"}
                      </span>
                      <span>Delta (A−B): {formatSigned(row.delta)}</span>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {rows.length > 8 && (
        <button
          type="button"
          onClick={() => setShowAll((prev) => !prev)}
          className="mt-2.5 w-full rounded-md border border-[#f2efe9]/12 bg-[#0b0d11] py-1.5 text-xs font-medium text-[#a8a49c] hover:text-[#f2efe9]"
        >
          {showAll ? "Show top 8 regions" : `Show all ${rows.length} regions`}
        </button>
      )}
    </section>
  );
}
