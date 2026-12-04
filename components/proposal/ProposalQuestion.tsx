"use client";

import { useState, type FormEvent } from "react";
import type { ProposalDoc } from "@/lib/proposal-doc";
import { proposalUi } from "@/lib/proposal-ui";

const field =
  "w-full rounded-xl border border-line bg-surface px-4 py-3.5 text-base text-ink placeholder:text-ink/35 transition-colors focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/10";

export default function ProposalQuestion({
  doc,
  token,
  expired,
}: {
  doc: ProposalDoc;
  token: string;
  expired: boolean;
}) {
  const all = proposalUi[doc.locale];
  const ui = all.question;
  const [message, setMessage] = useState(expired ? ui.renewDefault : "");
  const [call, setCall] = useState(false);
  const [website, setWebsite] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status === "sending") return;
    const text = message.trim();
    if (!text && !call) {
      setError(ui.error);
      document.getElementById("pq-message")?.focus();
      return;
    }
    setError("");
    setStatus("sending");
    try {
      const res = await fetch("/api/proposta/duvida", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, message: text, call, website }),
      });
      if (res.ok) {
        setStatus("sent");
        return;
      }
      setStatus("idle");
      setError(res.status === 422 ? ui.error : all.errors.generic);
    } catch {
      setStatus("idle");
      setError(all.errors.generic);
    }
  }

  return (
    <section className="grid gap-6 border-t border-line py-12 lg:grid-cols-12 lg:gap-10">
      <div className="lg:col-span-4">
        <h2 className="font-display text-xl font-extrabold uppercase">{expired ? ui.renewTitle : ui.title}</h2>
        <p className="mt-3 text-sm leading-relaxed text-muted">{ui.text}</p>
      </div>

      <div className="lg:col-span-8">
        {status === "sent" ? (
          <p role="status" className="text-base leading-relaxed">
            {ui.success}
          </p>
        ) : (
          <form onSubmit={onSubmit} noValidate className="relative max-w-prose space-y-5">
            <div>
              <label htmlFor="pq-message" className="font-mono text-[11px] font-semibold uppercase tracking-widest">
                {ui.message}
              </label>
              <textarea
                id="pq-message"
                name="message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={4}
                maxLength={2000}
                className={`${field} mt-2 resize-y`}
              />
            </div>

            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                name="call"
                checked={call}
                onChange={(e) => setCall(e.target.checked)}
                className="mt-1 h-4 w-4 shrink-0 accent-ink"
              />
              <span className="text-sm leading-relaxed">{ui.call}</span>
            </label>

            <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
              <label>
                Website
                <input
                  name="website"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  tabIndex={-1}
                  autoComplete="off"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={status === "sending"}
              className="btn-brut-ghost px-7 py-3.5 disabled:opacity-60"
            >
              {status === "sending" ? all.sending : ui.submit}
            </button>

            {error && (
              <p role="alert" className="text-sm text-red-700">
                {error}
              </p>
            )}
          </form>
        )}
      </div>
    </section>
  );
}
