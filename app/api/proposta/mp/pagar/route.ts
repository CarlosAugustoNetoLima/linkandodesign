import { randomUUID } from "node:crypto";
import { isEmail, makeLimiter } from "@/lib/mail";
import { cardMaxInstallments, mpConfig, mpCreatePayment, MpError } from "@/lib/mercadopago";
import { openToken, siteUrl, type PayPayload } from "@/lib/proposal-token";
import { allowedOrigin, oversized } from "@/lib/request-guard";

export const runtime = "nodejs";

const tooMany = makeLimiter(20, 60 * 60 * 1000);

// Pix vence em 24 horas. O MP aceita a data com offset: usamos o horário de Brasília (-03:00).
function pixExpiration(): string {
  const brasilia = new Date(Date.now() + 24 * 60 * 60 * 1000 - 3 * 60 * 60 * 1000);
  return brasilia.toISOString().replace("Z", "-03:00");
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

// O cliente envia o formData do Payment Brick. O valor não vem dele: transaction_amount é o do token pay.
export async function POST(req: Request) {
  if (!allowedOrigin(req)) return Response.json({ error: "origin" }, { status: 403 });
  if (oversized(req, 60_000)) return Response.json({ error: "large" }, { status: 413 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "invalid" }, { status: 400 });
  }
  const b = obj(body);

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (tooMany(ip)) return Response.json({ error: "rate" }, { status: 429 });

  const token = typeof b.token === "string" ? b.token : "";
  const p = token ? openToken<PayPayload>("pay", token) : null;
  if (!p) return Response.json({ error: "invalid" }, { status: 400 });
  if (p.currency !== "BRL" || p.payment === "wise") return Response.json({ error: "method" }, { status: 422 });

  const cfg = mpConfig();
  if (!cfg) return Response.json({ error: "not_configured" }, { status: 503 });

  const isPix = p.payment === "pix-plan" || p.payment === "pix-full";
  const fd = obj(b.formData);
  const payer = obj(fd.payer);
  const formEmail = typeof payer.email === "string" ? payer.email.trim() : "";
  const idNumber = obj(payer.identification);
  const payerBody: Record<string, unknown> = { email: isEmail(formEmail) ? formEmail : p.signerEmail };
  if (typeof idNumber.type === "string" && typeof idNumber.number === "string" && idNumber.number) {
    payerBody.identification = { type: idNumber.type, number: idNumber.number };
  }

  // O MP só aceita notification_url pública em https: em localhost fica de fora e vale o webhook do painel.
  const site = siteUrl(req);
  const create: Record<string, unknown> = {
    transaction_amount: p.amount,
    description: `${p.full ? "Pagamento à vista" : "Entrada"} — ${p.project}`,
    external_reference: p.code,
    ...(site.startsWith("https://") ? { notification_url: `${site}/api/proposta/mp/webhook` } : {}),
    payer: payerBody,
    // O webhook reabre este token para ter os dados do pedido (sem banco).
    metadata: { pay_token: token },
  };

  if (isPix) {
    if (fd.payment_method_id !== "pix") return Response.json({ error: "method" }, { status: 422 });
    create.payment_method_id = "pix";
    create.date_of_expiration = pixExpiration();
  } else {
    // Cartão: só crédito, e parcelas de 1 até CARD_WITH_INTEREST (o Brick já oferece só essas).
    const max = cardMaxInstallments();
    const installments = fd.installments;
    if (b.selectedPaymentMethod !== "creditCard" && b.selectedPaymentMethod !== "credit_card") {
      return Response.json({ error: "method" }, { status: 422 });
    }
    if (typeof fd.token !== "string" || !fd.token || fd.token.length > 500) return Response.json({ error: "invalid" }, { status: 422 });
    if (typeof fd.payment_method_id !== "string" || !fd.payment_method_id || fd.payment_method_id === "pix") {
      return Response.json({ error: "method" }, { status: 422 });
    }
    if (typeof installments !== "number" || !Number.isInteger(installments) || installments < 1 || installments > max) {
      return Response.json({ error: "installments" }, { status: 422 });
    }
    create.token = fd.token;
    create.payment_method_id = fd.payment_method_id;
    create.installments = installments;
    if (fd.issuer_id !== undefined && fd.issuer_id !== null && fd.issuer_id !== "") create.issuer_id = String(fd.issuer_id);
  }

  let mp;
  try {
    mp = await mpCreatePayment(create, randomUUID());
  } catch (err) {
    // Só status e mensagem do MP: nada de dados de cartão no log.
    const status = err instanceof MpError ? err.status : 0;
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[mp/pagar] falha ao criar o pagamento (${status}): ${message}`);
    return Response.json({ error: "mp" }, { status: 502 });
  }
  return Response.json({ id: String(mp.id), status: mp.status, status_detail: mp.status_detail });
}
