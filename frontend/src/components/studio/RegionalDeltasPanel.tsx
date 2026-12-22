"use client";

import styles from "./Studio.module.css";
import { formatDestrieuxName } from "../brain/brainMesh";
import { Search, X } from "lucide-react";
import React, { useMemo, useState } from "react";
import { formatSigned } from "@/lib/qaEngine";
import { formatRegionId } from "@/lib/regions";
import type { CompareResponse } from "@/types/comparison";

interface RegionalDeltasPanelProps {
  comparison: CompareResponse;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

type HemiFilter = "ALL" | "L" | "R";
type SortMode = "abs" | "pos" | "neg";

export function RegionalDeltasPanel({ comparison, selectedId, onSelect }: RegionalDeltasPanelProps) {
  const [hemi, setHemi] = useState<HemiFilter>("ALL");
  const [sortMode, setSortMode] = useState<SortMode>("abs");
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const selected = selectedId ? formatRegionId(selectedId) : null;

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
    <section aria-label="Regional Cortical Surface Differences" className={styles.regions}>
      <h2 className={styles.eyebrow}>Regions <span>{rows.length} MATCHING REGIONS</span></h2>
      {selected && (
        <div className={styles.selected}>
          <button type="button" onClick={() => onSelect(null)} title="Deselect region" aria-label="Deselect region"><X size={15} /></button>
          <h3>{formatDestrieuxName(selected.atlasKey, selected.hemisphere)}</h3>
          <p>{selected.id} · {selected.lobe}</p>
          <p>Design A {regionMeans.mapA.get(selected.id)?.toFixed(3)} · Design B {regionMeans.mapB.get(selected.id)?.toFixed(3)}</p>
          <p>Δ {formatSigned(comparison.difference.signed_region_deltas[selected.id])}</p>
          <p>{selected.corticalContext}</p>
        </div>
      )}
      <div className={styles.regionFilters}>
        <label>
          <Search size={14} aria-hidden="true" />
          <input type="search" aria-label="Filter cortical regions by name or atlas key" placeholder="Search regions…" value={query} onChange={e => setQuery(e.target.value)} />
        </label>
        <div role="group" aria-label="Hemisphere filter">
          {(["ALL", "L", "R"] as const).map(h => (
            <button key={h} type="button" aria-pressed={hemi === h} onClick={() => setHemi(h)}>
              {h === "ALL" ? "All" : `${h}:`}
            </button>
          ))}
        </div>
        <select aria-label="Sort cortical regions" value={sortMode} onChange={e => setSortMode(e.target.value as SortMode)}>
          <option value="abs">Largest change</option>
          <option value="pos">Higher in A</option>
          <option value="neg">Higher in B</option>
        </select>
      </div>
      {!visibleRows.length && <p>No regions match this filter.</p>}
      <ul>
        {visibleRows.map(row => (
          <li key={row.id}>
            <button type="button" aria-pressed={selectedId === row.id}
              onClick={() => onSelect(selectedId === row.id ? null : row.id)} title={row.anatomicalName}>
              <span>{row.hemisphere}</span>
              <span>{row.anatomicalName}</span>
              <span style={{ color: row.delta === 0 ? "var(--muted)" : row.delta > 0 ? "var(--positive)" : "var(--negative)" }}>
                {formatSigned(row.delta)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {rows.length > 8 && (
        <button type="button" className={styles.more} onClick={() => setShowAll(!showAll)}>
          {showAll ? "Show top 8 regions" : `Show all ${rows.length} regions`}
        </button>
      )}
    </section>
  );
}
