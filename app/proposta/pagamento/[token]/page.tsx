import type { Metadata } from "next";
import PayPanel from "@/components/proposal/PayPanel";
import { cardMaxInstallments, mpConfig } from "@/lib/mercadopago";
import { getLocale } from "@/lib/locale";
import { wiseLines } from "@/lib/payment-info";
import { money, optionLabel } from "@/lib/proposal-doc";
import { openToken, type PayPayload } from "@/lib/proposal-token";
import { fill, proposalUi } from "@/lib/proposal-ui";

type Props = { params: { token: string } };

export function generateMetadata({ params }: Props): Metadata {
  const locale = openToken<PayPayload>("pay", params.token)?.locale ?? getLocale();
  return {
    title: proposalUi[locale].pay.metaTitle,
    robots: { index: false, follow: false },
  };
}

// Página do cliente com a cobrança da entrada: Pix e cartão pelo Mercado Pago (Brick na página) ou transferência pela Wise.
export default async function PayPage({ params }: Props) {
  const p = openToken<PayPayload>("pay", params.token);

  if (!p) {
    const ui = proposalUi[getLocale()];
    return (
      <div className="mx-auto max-w-3xl px-5 pb-24 pt-14 md:pt-24">
        <p className="label">[{ui.pay.label}]</p>
        <h1 className="mt-4 font-display text-h1 font-extrabold uppercase">{ui.invalidTitle}</h1>
        <p className="mt-6 text-lg leading-relaxed text-muted">{ui.invalidText}</p>
      </div>
    );
  }

  const ui = proposalUi[p.locale];
  const t = ui.pay;
  const kind = p.full ? t.fullKind : t.entryKind;

  const cfg = p.payment === "wise" ? null : mpConfig();
  const mp = cfg
    ? {
        publicKey: cfg.publicKey,
        amount: p.amount,
        maxInstallments: cardMaxInstallments(),
        locale: p.locale === "en" ? ("en-US" as const) : ("pt-BR" as const),
        signerEmail: p.signerEmail,
      }
    : null;
  const wise = p.payment === "wise" ? wiseLines(p.currency) : null;

  return (
    <div className="mx-auto max-w-3xl px-5 pb-24 pt-14 md:pt-24">
      <p className="label">[{t.label}]</p>
      <h1 className="mt-4 font-display text-h1 font-extrabold uppercase">{p.project}</h1>
      <p className="mt-6 text-lg leading-relaxed text-muted">
        {fill(t.optionLine, { option: optionLabel(p.option, p.locale, false), kind })}
      </p>
      <p className="mt-4 font-display text-h2 font-extrabold">{money(p.amount, p.currency)}</p>

      <div className="mt-12 md:mt-16">
        <PayPanel
          token={params.token}
          ui={t}
          payment={p.payment}
          mp={mp}
          wise={wise}
          reference={p.code}
        />
      </div>
    </div>
  );
}
