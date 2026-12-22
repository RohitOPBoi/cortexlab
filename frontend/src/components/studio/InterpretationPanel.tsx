import type { CompareResponse } from "@/types/comparison";
import styles from "./Studio.module.css";

export function InterpretationPanel({ comparison }: { comparison: CompareResponse }) {
  const { preferred_design, confidence_qualifier, summary, recommendations, limitations } = comparison.interpretation;
  const a = comparison.design_a.image_metrics;
  const b = comparison.design_b.image_metrics;

  const review = comparison.thumbnail_review;
  if (review) return (
    <section aria-label="Thumbnail analysis" className={styles.analysis}>
      <div>
        <h2 className={styles.eyebrow}>Score breakdown</h2>
        <h3>{review.summary}</h3>
        {review.video_title && <p className="wrap-anywhere">Video title · <strong>{review.video_title}</strong></p>}
        {review.metrics.map(metric => (
          <div key={metric.label} className="my-4">
            <strong>{metric.label}</strong>
            <div className={styles.scores}>
              {(["A", "B"] as const).map(side => {
                const value = side === "A" ? metric.a : metric.b;
                return <div key={side} data-winner={value > Math.min(metric.a, metric.b)}>
                  <span>{side}</span>
                  <div><i style={{width: value + "%"}} /></div>
                  <strong>{value}</strong>
                </div>;
              })}
            </div>
          </div>
        ))}
        <ul>{review.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
      </div>
      <div>
        <h2 className={styles.eyebrow}>What to try next</h2>
        {review.suggestions.map(tip => <p key={tip}>{tip}</p>)}
      </div>
      <div>
        <h2 className={styles.eyebrow}>{review.model}</h2>
        <p>Each score runs from 0 to 100. It describes the preview, without estimating click probability or measuring a brain response.</p>
      </div>
    </section>
  );

  return (
    <section aria-label="Verdict and Actionable Design Hypotheses" className={styles.analysis}>
      {a && b && (
        <div>
          <h2 className={styles.eyebrow}>Observed differences</h2>
          <ul>
            {(["brightness", "contrast", "edge_density"] as const).map(key => {
              const delta = a[key] - b[key];
              const feature = key === "edge_density" ? "Edge density" : key === "brightness" ? "Brightness" : "Contrast";
              return (
                <li key={key}>
                  {feature} {Math.abs(delta) < 0.0005
                    ? "is nearly identical in both designs."
                    : <>is <strong>{(Math.abs(delta) * 100).toFixed(1)} percentage points higher in {delta > 0 ? "A" : "B"}</strong>.</>}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <div>
        <h2 className={styles.eyebrow}>Interpretation</h2>
        <h3>{preferred_design === "INCONCLUSIVE" ? "No clear winner" : `Design ${preferred_design} preferred`}</h3>
        <p>{summary}</p>
        <p>{confidence_qualifier}</p>
      </div>
      {recommendations.length > 0 && (
        <div>
          <h2 className={styles.eyebrow}>Next steps</h2>
          {recommendations.map(rec => <p key={rec}>{rec}</p>)}
        </div>
      )}
      <div>
        <h2 className={styles.eyebrow}>Limits</h2>
        <ul>{limitations.map(lim => <li key={lim}>{lim}</li>)}</ul>
      </div>
    </section>
  );
}
