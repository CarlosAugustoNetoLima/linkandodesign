"use client";

// Payment Brick (Pix ou cartão de crédito, dentro da página) e, depois de enviado, o Status Screen Brick com o QR e o status.
// Carregado só no navegador (ver PayPanel). O valor vai do servidor: o cliente não escolhe quanto paga.
import Link from "next/link";
import { useMemo, useState, type ComponentProps } from "react";
import { initMercadoPago, Payment, StatusScreen } from "@mercadopago/sdk-react";

type PaymentProps = ComponentProps<typeof Payment>;

export type MpCheckoutProps = {
  token: string;
  publicKey: string;
  amount: number;
  payment: "pix-plan" | "pix-full" | "card";
  maxInstallments: number;
  locale: "pt-BR" | "en-US";
  signerEmail: string;
  note: string;
  error: string;
  backHome: string;
};

// Cores da marca: texto e botão em #27272b, fundo branco.
const INK = "#27272b";
const WHITE = "#ffffff";
const ACCENT = "#eefb6e";

// O SDK guarda a instância no módulo: inicializa uma vez por chave pública.
let initializedWith: string | null = null;
function ensureInit(publicKey: string, locale: MpCheckoutProps["locale"]) {
  if (initializedWith === publicKey) return;
  initMercadoPago(publicKey, { locale });
  initializedWith = publicKey;
}

export default function MpCheckout({ token, publicKey, amount, payment, maxInstallments, locale, signerEmail, note, error, backHome }: MpCheckoutProps) {
  ensureInit(publicKey, locale);
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const initialization = useMemo(() => ({ amount, payer: { email: signerEmail } }), [amount, signerEmail]);
  const customization = useMemo<PaymentProps["customization"]>(
    () => ({
      visual: {
        hideFormTitle: true,
        style: {
          theme: "default",
          customVariables: {
            textPrimaryColor: INK,
            textSecondaryColor: INK,
            baseColor: INK,
            buttonTextColor: ACCENT,
            formBackgroundColor: WHITE,
            inputBackgroundColor: WHITE,
          },
        },
      },
      paymentMethods: payment === "card" ? { creditCard: "all", minInstallments: 1, maxInstallments } : { bankTransfer: ["pix"] },
    }),
    [payment, maxInstallments],
  );

  async function onSubmit({ formData, selectedPaymentMethod }: Parameters<PaymentProps["onSubmit"]>[0]) {
    setFailed(false);
    try {
      const res = await fetch("/api/proposta/mp/pagar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, formData, selectedPaymentMethod }),
      });
      const data = (await res.json().catch(() => null)) as { id?: unknown } | null;
      if (res.ok && data && (typeof data.id === "string" || typeof data.id === "number")) setPaymentId(String(data.id));
      else setFailed(true);
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className="space-y-6">
      {paymentId ? (
        <StatusScreen
          initialization={{ paymentId }}
          locale={locale}
          onError={(e) => console.error("[mp] status screen:", e.cause)}
        />
      ) : (
        <Payment
          initialization={initialization}
          customization={customization}
          locale={locale}
          onSubmit={onSubmit}
          onError={(e) => console.error("[mp] payment brick:", e.cause)}
        />
      )}
      <p className="max-w-prose text-base leading-relaxed text-muted">{note}</p>
      {/* Depois do envio, a tela de status fica parada: dá ao cliente o caminho de volta. */}
      {paymentId && (
        <Link href="/" className="btn-brut-ghost inline-block px-7 py-3.5">
          {backHome}
        </Link>
      )}
      {failed && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
