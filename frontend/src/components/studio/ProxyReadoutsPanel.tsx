"use client";

import styles from "./Studio.module.css";
import { SIGNAL_META, formatSigned } from "@/lib/qaEngine";
import { SIGNAL_KEYS } from "@/lib/validateComparison";
import type { CompareResponse } from "@/types/comparison";

interface ProxyReadoutsPanelProps {
  comparison: CompareResponse;
}

export function ProxyReadoutsPanel({ comparison }: ProxyReadoutsPanelProps) {
  const { design_a, design_b, difference } = comparison;

  const a = design_a.image_metrics;
  const b = design_b.image_metrics;
  return (
    <>
      {a && b && (
        <section aria-label="Image measurements" className={styles.measurements}>
          <h2 className={styles.eyebrow}>Image measurements</h2>
          <table>
            <thead>
              <tr><th>Feature</th><th>Design A</th><th>Design B</th></tr>
            </thead>
            <tbody>
              {(["brightness", "contrast", "edge_density"] as const).map(key => (
                <tr key={key}>
                  <th scope="row">{key === "edge_density" ? "Edge density" : key === "brightness" ? "Brightness" : "Contrast"}</th>
                  <td>{(100 * a[key]).toFixed(1)}%</td>
                  <td>{(100 * b[key]).toFixed(1)}%</td>
                </tr>
              ))}
              {comparison.visual_similarity != null && (
                <tr title="SqueezeNet feature cosine similarity. Image content only.">
                  <th scope="row">Visual similarity</th>
                  <td colSpan={2}>{(100 * comparison.visual_similarity).toFixed(1)}%</td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
      )}
      <section aria-label="Signed Composite Proxy Readouts" className={styles.signals}>
        <h2 className={styles.eyebrow}>
          {comparison.provenance === "synthetic_demo" ? "Simulated signals" : "Model proxies"} <span>A − B</span>
        </h2>
        {SIGNAL_KEYS.map(key => {
          const delta = difference.composite_deltas[key];
          const a = design_a.composite_signals[key];
          const b = design_b.composite_signals[key];
          return (
            <details key={key}>
              <summary>
                <span>{SIGNAL_META[key].label}</span>
                <span style={{ color: delta === 0 ? "var(--muted)" : delta > 0 ? "var(--positive)" : "var(--negative)" }}>
                  {formatSigned(delta)}
                </span>
                <span aria-hidden="true" className={styles.scale}>
                  <i style={{
                    transform: `translate3d(${50 + Math.min(0, delta) * 50}%, 0, 0) scaleX(${Math.abs(delta) * 0.5})`,
                    background: delta > 0 ? "var(--positive)" : "var(--negative)",
                  }} />
                </span>
              </summary>
              <p>Design A {a.toFixed(3)} · Design B {b.toFixed(3)}</p>
            </details>
          );
        })}
      </section>
    </>
  );
}
