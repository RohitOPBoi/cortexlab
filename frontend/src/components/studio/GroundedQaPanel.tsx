"use client";

import { MessageSquare, Send, Sparkles } from "lucide-react";
import React, { useState } from "react";
import { requestBackendChat, requestBackendExplain } from "@/lib/apiClient";
import { answerComparisonQuestion } from "@/lib/qaEngine";
import type {
  BackendHealth,
  CompareResponse,
  PresetMeta,
  QaEntry,
} from "@/types/comparison";

interface GroundedQaPanelProps {
  comparison: CompareResponse;
  preset?: PresetMeta | null;
  backendHealth: BackendHealth;
  canUseBackendForCurrent: boolean;
  onStatusAnnouncement: (message: string) => void;
}

const QUICK_PROMPTS = [
  "Why did this design win?",
  "Which cortical regions changed most?",
  "Explain processing demand",
  "What should I revise next?",
  "Explain normalization & limits",
];

export function GroundedQaPanel({
  comparison,
  preset,
  backendHealth,
  canUseBackendForCurrent,
  onStatusAnnouncement,
}: GroundedQaPanelProps) {
  const [question, setQuestion] = useState("");
  const [preferBackend, setPreferBackend] = useState(false);
  const [pending, setPending] = useState(false);
  const [entries, setEntries] = useState<QaEntry[]>(() => {
    const initial = answerComparisonQuestion(
      "Why did this design win?",
      comparison,
      preset,
    );
    return [
      {
        id: `init-${comparison.comparison_id}`,
        question: "Initial Comparison Summary",
        answer: initial.answer,
        source: "offline_grounded",
        citations: initial.citations,
        timestamp: "Offline",
      },
    ];
  });
  const [notice, setNotice] = useState<string | null>(null);

  async function handleAsk(promptText: string) {
    const trimmed = promptText.trim();
    if (!trimmed || pending) return;
    setNotice(null);

    const shouldTryBackend =
      preferBackend && backendHealth.ok && canUseBackendForCurrent;

    if (shouldTryBackend) {
      setPending(true);
      const res = await requestBackendChat(comparison.comparison_id, trimmed);
      setPending(false);

      if (res.ok) {
        setEntries((prev) => [
          ...prev,
          {
            id: `${Date.now()}`,
            question: trimmed,
            answer: res.answer,
            source: "backend_chat",
            citations: [`comparison_id:${comparison.comparison_id}`],
            timestamp: "Backend",
          },
        ]);
        setQuestion("");
        onStatusAnnouncement("Answered via backend chat endpoint.");
        return;
      }
      setNotice(
        `${res.error} Answered using offline grounded analysis instead.`,
      );
    }

    const local = answerComparisonQuestion(trimmed, comparison, preset);
    setEntries((prev) => [
      ...prev,
      {
        id: `${Date.now()}`,
        question: trimmed,
        answer: local.answer,
        source: "offline_grounded",
        citations: local.citations,
        timestamp: "Offline",
      },
    ]);
    setQuestion("");
    onStatusAnnouncement("Answered using offline grounded comparison data.");
  }

  async function handleExplainViaBackend() {
    if (!backendHealth.ok || !canUseBackendForCurrent || pending) return;
    setPending(true);
    setNotice(null);
    const res = await requestBackendExplain(comparison.comparison_id);
    setPending(false);
    if (res.ok) {
      setEntries((prev) => [
        ...prev,
        {
          id: `${Date.now()}-explain`,
          question: "Backend /explain summary",
          answer: res.summary,
          source: "backend_explain",
          citations: [`comparison_id:${comparison.comparison_id}`],
          timestamp: "Backend",
        },
      ]);
      onStatusAnnouncement("Loaded explanation from backend /explain.");
    } else {
      setNotice(`${res.error} Active comparison preserved.`);
    }
  }

  return (
    <section
      aria-label="Offline-First Grounded Question and Answer"
      className="rounded-xl border border-[#f2efe9]/10 bg-[#111318] p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[#4fd1c5]" aria-hidden="true" />
          <h2 className="text-sm font-semibold tracking-tight text-[#f2efe9]">
            Grounded Q&amp;A
          </h2>
        </div>
        <span className="rounded border border-[#f2efe9]/12 bg-[#0d0f13] px-2 py-0.5 font-mono text-[10px] text-[#a8a49c]">
          OFFLINE-FIRST · GROUNDED
        </span>
      </div>

      {/* Quick prompt chips */}
      <div className="mb-3 flex flex-wrap gap-1.5">
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => void handleAsk(prompt)}
            className="rounded-full border border-[#f2efe9]/12 bg-[#0d0f13] px-2.5 py-1 text-[11px] text-[#d4d0c7] transition-colors hover:border-[#e2c275]/45 hover:text-[#f2efe9]"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Backend optional controls */}
      {backendHealth.ok && canUseBackendForCurrent && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#4fd1c5]/20 bg-[#4fd1c5]/[0.05] px-3 py-2 text-[11px]">
          <label className="inline-flex cursor-pointer items-center gap-2 text-[#d4d0c7]">
            <input
              type="checkbox"
              checked={preferBackend}
              onChange={(e) => setPreferBackend(e.target.checked)}
              className="accent-[#4fd1c5]"
            />
            <span>Route questions through backend /chat</span>
          </label>
          <button
            type="button"
            disabled={pending}
            onClick={() => void handleExplainViaBackend()}
            className="inline-flex items-center gap-1 rounded border border-[#4fd1c5]/35 px-2 py-0.5 font-mono text-[10px] text-[#4fd1c5] hover:bg-[#4fd1c5]/10 disabled:opacity-50"
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            Run /explain
          </button>
        </div>
      )}

      {notice && (
        <p
          role="status"
          className="mb-2.5 rounded border border-[#e2c275]/30 bg-[#e2c275]/10 px-2.5 py-1.5 text-[11px] text-[#e2c275]"
        >
          {notice}
        </p>
      )}

      {/* Transcript */}
      <div className="mb-3 max-h-64 space-y-2.5 overflow-y-auto pr-1">
        {entries.map((entry) => (
          <article
            key={entry.id}
            className="rounded-lg border border-[#f2efe9]/8 bg-[#0d0f13] p-3"
          >
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#e2c275]">
                {entry.question}
              </span>
              <span className="font-mono text-[10px] text-[#706d66]">
                {entry.source === "offline_grounded"
                  ? "Local Grounded"
                  : entry.source === "backend_chat"
                    ? "Backend /chat"
                    : "Backend /explain"}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#d4d0c7]">
              {entry.answer}
            </p>
            {entry.citations.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {entry.citations.map((cite) => (
                  <span
                    key={cite}
                    className="rounded bg-[#171a21] px-1.5 py-0.5 font-mono text-[10px] text-[#a8a49c]"
                  >
                    {cite}
                  </span>
                ))}
              </div>
            )}
          </article>
        ))}
      </div>

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleAsk(question);
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          aria-label="Ask a grounded question about the active comparison"
          placeholder="Ask about verdict, regions, normalization…"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          className="flex-1 rounded-lg border border-[#f2efe9]/15 bg-[#0b0d11] px-3 py-2 text-xs text-[#f2efe9] placeholder:text-[#706d66]"
        />
        <button
          type="submit"
          disabled={pending || question.trim().length === 0}
          aria-label="Submit question"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#e2c275] px-3.5 py-2 text-xs font-semibold text-[#0a0b0d] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{pending ? "…" : "Ask"}</span>
        </button>
      </form>
    </section>
  );
}
