import type { Metadata } from "next";
import ChargePanel from "@/components/proposal/ChargePanel";
import { mpConfig } from "@/lib/mercadopago";
import { wiseLines } from "@/lib/payment-info";
import { money, optionLabel } from "@/lib/proposal-doc";
import { chargeAmount, paymentLabel } from "@/lib/proposal-mail";
import { openToken, type ChargePayload } from "@/lib/proposal-token";

export const metadata: Metadata = {
  title: "Cobrança · Linkando Design",
  robots: { index: false, follow: false },
};

export default function ChargePage({ params }: { params: { token: string } }) {
  const charge = openToken<ChargePayload>("charge", params.token);
  const option = charge?.doc.options.find((o) => o.name === charge.option);

  if (!charge || !option) {
    return (
      <div className="mx-auto max-w-3xl px-5 pb-24 pt-14 md:pt-24">
        <p className="label">[Cobrança]</p>
        <h1 className="mt-4 font-display text-h1 font-extrabold uppercase">Cobrar a entrada</h1>
        <p className="mt-6 text-lg leading-relaxed text-muted">Link de cobrança inválido ou vencido (vale 120 dias).</p>
      </div>
    );
  }

  const { doc, payment } = charge;
  const amount = money(chargeAmount(doc, option, payment), doc.currency);
  const recipients = [charge.signerEmail];
  if (doc.email && doc.email.toLowerCase() !== charge.signerEmail.toLowerCase()) recipients.push(doc.email);

  return (
    <div className="mx-auto max-w-6xl px-5 pb-24 pt-14 md:pt-24">
      <p className="label">[Cobrança]</p>
      <h1 className="mt-4 font-display text-h1 font-extrabold uppercase">
        {payment === "pix-full" ? "Cobrar o pagamento à vista" : "Cobrar a entrada"}
      </h1>
      <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted">
        Só você vê esta página. Confira os dados e envie: o cliente recebe a página de pagamento por e-mail.
      </p>

      <div className="mt-14">
        <ChargePanel
          token={params.token}
          client={`${doc.name || "sem nome"} · ${doc.email || "sem e-mail"}`}
          option={optionLabel(charge.option, "pt", false)}
          paymentText={paymentLabel(payment, doc, option.price)}
          amount={amount}
          recipients={recipients}
          payment={payment}
          currency={doc.currency}
          mpReady={mpConfig() !== null}
          wiseReady={wiseLines(doc.currency) !== null}
        />
      </div>
    </div>
  );
}
