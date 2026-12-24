import type { ReactNode } from "react";
import styles from "./Studio.module.css";

interface Props {
  phase: "model" | "images" | "brain" | "preset";
  detail: ReactNode;
  onCancel?: () => void;
}

const labels = {
  model: "Loading local model",
  images: "Comparing thumbnails",
  brain: "Refreshing brain map",
  preset: "Opening example",
};

export function ComparisonProgress({ phase, detail, onCancel }: Props) {
  return (
    <div className={styles.progress} data-phase={phase}>
      <div className={styles.scanner} aria-hidden="true">
        <span>A</span>
        <div><i className={styles.mark} /></div>
        <span>B</span>
      </div>
      <div role="status" aria-live="polite" aria-atomic="true">
        <h2>{labels[phase]}</h2>
        <p>{detail}</p>
      </div>
      {onCancel && <button type="button" onClick={onCancel}>
        {phase === "brain" ? "Show scores" : "Cancel"}
      </button>}
    </div>
  );
}
