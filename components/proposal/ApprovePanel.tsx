"use client";

import { useState, type FormEvent } from "react";
import { money, optionLabel, type ProposalDoc } from "@/lib/proposal-doc";
import type { ApprovePayload } from "@/lib/proposal-token";

const field =
  "w-full rounded-xl border border-line bg-surface px-4 py-3.5 text-base text-ink transition-colors focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/10";

type Result = { kind: "ok"; url: string; dryRun: boolean } | { kind: "invalid" } | { kind: "error"; text: string };

// Arredonda para múltiplos de 50, como o preço cotado.
const round50 = (v: number) => Math.round(v / 50) * 50;

export default function ApprovePanel({
  token,
  doc,
  internal,
}: {
  token: string;
  doc: ProposalDoc;
  internal: ApprovePayload["internal"];
}) {
  const [values, setValues] = useState<string[]>(() => doc.options.map((o) => String(o.price)));
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const range = (lower: number, upper: number | null, conv: (v: number) => number, cur: "BRL" | "EUR" | "USD") =>
    upper === null ? `a partir de ${money(conv(lower), cur)}` : `${money(conv(lower), cur)} a ${money(conv(upper), cur)}`;
  const factor = internal.factor;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending || result?.kind === "ok") return;
    setSending(true);
    setResult(null);
    try {
      const res = await fetch("/api/proposta/aprovar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, prices: values.map((v) => Math.round(Number(v))) }),
      });
      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; url?: string; dryRun?: boolean; error?: string }
        | null;
      if (res.ok && data?.ok) {
        setResult({ kind: "ok", url: data.url ?? "", dryRun: data.dryRun === true });
      } else if (res.status === 422) {
        setResult({ kind: "invalid" });
      } else {
        setResult({ kind: "error", text: data?.error ?? `HTTP ${res.status}` });
      }
    } catch {
      setResult({ kind: "error", text: "falha de rede" });
    } finally {
      setSending(false);
    }
  }

  const done = result?.kind === "ok";

  return (
    <div className="grid gap-10 lg:grid-cols-12">
      <div className="space-y-8 lg:col-span-5">
        <dl className="grid gap-5 text-sm sm:grid-cols-2 lg:grid-cols-1">
          <div>
            <dt className="font-mono text-[11px] font-semibold uppercase tracking-widest text-muted">Cliente</dt>
            <dd className="mt-1.5 text-base">
              {doc.name} · {doc.email}
            </dd>
          </div>
          <div>
            <dt className="font-mono text-[11px] font-semibold uppercase tracking-widest text-muted">Classe</dt>
            <dd className="mt-1.5 text-base">{internal.cls}</dd>
          </div>
          <div>
            <dt className="font-mono text-[11px] font-semibold uppercase tracking-widest text-muted">Faixa interna</dt>
            <dd className="mt-1.5 text-base">{range(internal.lower, internal.upper, (v) => v, "BRL")}</dd>
          </div>
          {factor !== null && (
            <div>
              <dt className="font-mono text-[11px] font-semibold uppercase tracking-widest text-muted">
                Faixa em {doc.currency}
              </dt>
              <dd className="mt-1.5 text-base">
                {range(internal.lower, internal.upper, (v) => round50(v * factor), doc.currency)}
              </dd>
            </div>
          )}
        </dl>

        {internal.notes.length > 0 && (
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-muted">Notas</p>
            <ul className="mt-3 max-w-prose space-y-2 text-sm leading-relaxed">
              {internal.notes.map((n) => (
                <li key={n} className="flex gap-3">
                  <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-ink" />
                  <span>{n}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <form onSubmit={onSubmit} className="space-y-6 lg:col-span-7">
        <fieldset className="space-y-5">
          <legend className="font-mono text-[11px] font-semibold uppercase tracking-widest text-muted">
            Preços enviados ao cliente ({doc.currency})
          </legend>
          {doc.options.map((o, i) => (
            <label key={o.name} className="block">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-widest">
                {optionLabel(o.name, "pt", false)}
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                value={values[i]}
                onChange={(e) => setValues((cur) => cur.map((v, j) => (j === i ? e.target.value : v)))}
                disabled={sending || done}
                className={`${field} mt-2`}
              />
            </label>
          ))}
        </fieldset>

        <div className="flex flex-wrap items-center gap-4">
          <button type="submit" disabled={sending || done} className="btn-brut px-9 py-4 text-lg disabled:translate-y-0 disabled:opacity-60">
            {sending ? "Enviando…" : "Enviar ao cliente"}
          </button>
        </div>

        {result?.kind === "ok" && (
          <div role="status" className="space-y-2 text-base leading-relaxed">
            <p>
              Proposta enviada para {doc.email}.{result.dryRun ? " Teste: nada foi enviado." : ""}
            </p>
            {result.url && (
              <p>
                <a href={result.url} className="underline underline-offset-4">
                  Abrir a página do cliente
                </a>
              </p>
            )}
          </div>
        )}
        {result?.kind === "invalid" && (
          <p role="alert" className="text-sm text-red-700">
            Valores inválidos.
          </p>
        )}
        {result?.kind === "error" && (
          <p role="alert" className="text-sm text-red-700">
            Não foi possível enviar: {result.text}
          </p>
        )}
      </form>
    </div>
  );
}
