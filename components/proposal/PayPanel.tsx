"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import type { WiseLine } from "@/lib/payment-info";
import type { PaymentChoice } from "@/lib/proposal-accept";
import type { ProposalUi } from "@/lib/proposal-ui";

// Brick do Mercado Pago só no navegador (usa window e o SDK da página do MP).
const MpCheckout = dynamic(() => import("@/components/proposal/MpCheckout"), { ssr: false });

const MONO = "font-mono text-[11px] font-semibold uppercase tracking-widest";

type Status = "idle" | "sending" | "sent" | "error";

// Botão de copiar: mostra "Copiado" por um instante depois de copiar.
function CopyButton({ text, label, done }: { text: string; label: string; done: string }) {
  const [copied, setCopied] = useState(false);
  async function onClick() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }
  return (
    <button type="button" onClick={onClick} className="btn-brut-ghost shrink-0 px-4 py-2 text-sm">
      {copied ? done : label}
    </button>
  );
}

// Pix e cartão: Payment Brick do Mercado Pago (mp = null quando o MP não está configurado). Wise: dados da transferência e "Já fiz a transferência".
export default function PayPanel({
  token,
  ui,
  payment,
  mp,
  wise,
  reference,
}: {
  token: string;
  ui: ProposalUi["pay"];
  payment: PaymentChoice;
  mp: { publicKey: string; amount: number; maxInstallments: number; locale: "pt-BR" | "en-US"; signerEmail: string } | null;
  wise: WiseLine[] | null;
  reference: string;
}) {
  const [status, setStatus] = useState<Status>("idle");
  const isWise = payment === "wise";

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status === "sending" || status === "sent") return;
    const website = String(new FormData(e.currentTarget).get("website") ?? "");
    setStatus("sending");
    try {
      const res = await fetch("/api/proposta/pago", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, website }),
      });
      setStatus(res.ok ? "sent" : "error");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="space-y-14">
      {payment !== "wise" && (
        <section className="space-y-6">
          {mp ? (
            <MpCheckout
              token={token}
              publicKey={mp.publicKey}
              amount={mp.amount}
              payment={payment}
              maxInstallments={mp.maxInstallments}
              locale={mp.locale}
              signerEmail={mp.signerEmail}
              note={ui.mpNote}
              error={ui.mpError}
              backHome={ui.backHome}
            />
          ) : (
            <p className="text-base leading-relaxed text-muted">{ui.mpUnavailable}</p>
          )}
        </section>
      )}

      {isWise && (
        <section className="space-y-6">
          {wise ? (
            <dl className="divide-y divide-line border-y border-line">
              {wise.map((line, i) => (
                <div key={`${line.label}-${i}`} className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                  <dt className={`${MONO} text-muted`}>{line.label}</dt>
                  <dd className="flex min-w-0 items-center justify-between gap-4 sm:justify-end">
                    <span className="min-w-0 break-all text-base">{line.value}</span>
                    <CopyButton text={line.value} label={ui.copy} done={ui.copied} />
                  </dd>
                </div>
              ))}
              <div className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                <dt className={`${MONO} text-muted`}>{ui.wiseReference}</dt>
                <dd className="flex min-w-0 items-center justify-between gap-4 sm:justify-end">
                  <span className="min-w-0 break-all font-mono text-base">{reference}</span>
                  <CopyButton text={reference} label={ui.copy} done={ui.copied} />
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-base leading-relaxed text-muted">{ui.wiseMissing}</p>
          )}
        </section>
      )}

      {isWise && (
        <form onSubmit={onSubmit} className="space-y-5 border-t border-line pt-12">
          {/* Campo de armadilha: escondido para pessoas, o robô que preencher é descartado no servidor. */}
          <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
          <button type="submit" disabled={status === "sending" || status === "sent"} className="btn-brut-ghost px-7 py-3.5 disabled:opacity-60">
            {status === "sending" ? ui.sending : ui.paidWise}
          </button>
          {status === "sent" && (
            <>
              <p role="status" className="max-w-prose text-base leading-relaxed">
                {ui.paidDone}
              </p>
              <Link href="/" className="btn-brut-ghost inline-block px-7 py-3.5">
                {ui.backHome}
              </Link>
            </>
          )}
          {status === "error" && (
            <p role="alert" className="text-sm text-red-700">
              {ui.paidError}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
