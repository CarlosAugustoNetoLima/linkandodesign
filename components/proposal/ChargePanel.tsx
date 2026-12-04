"use client";

import { useState, type FormEvent } from "react";
import type { PaymentChoice } from "@/lib/proposal-accept";
import type { DocCurrency } from "@/lib/proposal-doc";

const field =
  "w-full rounded-xl border border-line bg-surface px-4 py-3.5 text-base text-ink transition-colors focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/10";
const MONO = "font-mono text-[11px] font-semibold uppercase tracking-widest";

const ERRORS: Record<string, string> = {
  origin: "Pedido recusado pelo site. Recarregue a página e tente de novo.",
  large: "Pedido grande demais. Recarregue a página e tente de novo.",
  invalid: "Link de cobrança inválido ou vencido (vale 120 dias).",
  option: "A opção escolhida não existe mais na proposta.",
  rate: "Muitas tentativas. Espere um pouco e tente de novo.",
  not_configured: "O envio de e-mail não está configurado neste ambiente.",
  send_failed: "Não foi possível enviar o e-mail agora. Tente de novo.",
};

type Result = { kind: "ok"; url: string; dryRun: boolean } | { kind: "error"; text: string };

export default function ChargePanel({
  token,
  client,
  option,
  paymentText,
  amount,
  recipients,
  payment,
  currency,
  mpReady,
  wiseReady,
}: {
  token: string;
  client: string;
  option: string;
  paymentText: string;
  amount: string;
  recipients: string[];
  payment: PaymentChoice;
  currency: DocCurrency;
  mpReady: boolean;
  wiseReady: boolean;
}) {
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [copied, setCopied] = useState(false);
  const done = result?.kind === "ok";

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending || done) return;
    setSending(true);
    setResult(null);
    setCopied(false);
    try {
      const res = await fetch("/api/proposta/cobranca", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, website: "" }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; url?: string; dryRun?: boolean; error?: string } | null;
      if (res.ok && data?.ok) {
        setResult({ kind: "ok", url: data.url ?? "", dryRun: data.dryRun === true });
      } else {
        setResult({ kind: "error", text: ERRORS[data?.error ?? ""] ?? `Não foi possível enviar (HTTP ${res.status}).` });
      }
    } catch {
      setResult({ kind: "error", text: "Falha de rede. Tente de novo." });
    } finally {
      setSending(false);
    }
  }

  async function copy(text: string) {
    await navigator.clipboard.writeText(text);
    setCopied(true);
  }

  const warning =
    payment === "wise"
      ? !wiseReady
        ? `WISE_${currency} não está configurado: o cliente verá só o aviso de que os dados chegam por e-mail.`
        : null
      : !mpReady
        ? "MP_ACCESS_TOKEN e NEXT_PUBLIC_MP_PUBLIC_KEY não estão configurados: o cliente verá o aviso de que o pagamento chega por e-mail."
        : null;

  return (
    <div className="grid gap-10 lg:grid-cols-12">
      <dl className="grid gap-5 text-sm sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1">
        <div>
          <dt className={`${MONO} text-muted`}>Cliente</dt>
          <dd className="mt-1.5 break-all text-base">{client}</dd>
        </div>
        <div>
          <dt className={`${MONO} text-muted`}>Opção</dt>
          <dd className="mt-1.5 text-base">{option}</dd>
        </div>
        <div>
          <dt className={`${MONO} text-muted`}>Forma de pagamento</dt>
          <dd className="mt-1.5 text-base">{paymentText}</dd>
        </div>
        <div>
          <dt className={`${MONO} text-muted`}>Valor a cobrar</dt>
          <dd className="mt-1.5 font-display text-h2 font-extrabold">{amount}</dd>
        </div>
        <div>
          <dt className={`${MONO} text-muted`}>E-mail que recebe</dt>
          <dd className="mt-1.5 break-all text-base">{recipients.join(", ")}</dd>
        </div>
      </dl>

      <form onSubmit={onSubmit} className="space-y-6 lg:col-span-7">
        {warning && (
          <p className="border-l-2 border-ink pl-4 text-sm leading-relaxed">{warning}</p>
        )}

        <div className="flex flex-wrap items-center gap-4">
          <button type="submit" disabled={sending || done} className="btn-brut px-9 py-4 text-lg disabled:translate-y-0 disabled:opacity-60">
            {sending ? "Enviando…" : "Enviar cobrança ao cliente"}
          </button>
        </div>

        {result?.kind === "ok" && (
          <div role="status" className="space-y-3 text-base leading-relaxed">
            <p>
              Enviado para {recipients.join(", ")}.{result.dryRun ? " Teste: nada foi enviado." : ""}
            </p>
            {result.url && (
              <div className="space-y-2">
                <p className={`${MONO} text-muted`}>Página de pagamento</p>
                <p className="break-all text-sm">{result.url}</p>
                <button type="button" onClick={() => copy(result.url)} className="btn-brut-ghost px-5 py-2.5 text-sm">
                  {copied ? "Copiado" : "Copiar link"}
                </button>
              </div>
            )}
          </div>
        )}
        {result?.kind === "error" && (
          <p role="alert" className="text-sm text-red-700">
            {result.text}
          </p>
        )}
      </form>
    </div>
  );
}
