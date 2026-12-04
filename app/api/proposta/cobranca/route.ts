import { updateLead } from "@/lib/crm";
import { isEmail, makeLimiter, sendClientMail, smtpConfigured } from "@/lib/mail";
import { money } from "@/lib/proposal-doc";
import { chargeAmount, dryRunSave, paymentRequestEmail } from "@/lib/proposal-mail";
import { openToken, sealToken, siteUrl, type ChargePayload, type PayPayload } from "@/lib/proposal-token";
import { allowedOrigin, oversized } from "@/lib/request-guard";

export const runtime = "nodejs";

const tooMany = makeLimiter(20, 60 * 60 * 1000);

// O Carlos abre a cobrança depois do contrato assinado e envia ao cliente a página de pagamento da entrada.
export async function POST(req: Request) {
  if (!allowedOrigin(req)) return Response.json({ error: "origin" }, { status: 403 });
  if (oversized(req, 40_000)) return Response.json({ error: "large" }, { status: 413 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "invalid" }, { status: 400 });
  }
  const b = (body && typeof body === "object" ? body : {}) as { token?: unknown; website?: unknown };
  if (typeof b.website === "string" && b.website.trim()) return Response.json({ ok: true });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (tooMany(ip)) return Response.json({ error: "rate" }, { status: 429 });

  const charge = typeof b.token === "string" ? openToken<ChargePayload>("charge", b.token) : null;
  if (!charge) return Response.json({ error: "invalid" }, { status: 400 });
  const { doc, option, payment } = charge;
  const o = doc.options.find((x) => x.name === option);
  if (!o) return Response.json({ error: "option" }, { status: 422 });

  const dryRun = process.env.LEAD_DRY_RUN === "1";
  if (!dryRun && !smtpConfigured()) return Response.json({ error: "not_configured" }, { status: 503 });

  const amount = chargeAmount(doc, o, payment);
  const p: PayPayload = {
    code: doc.code,
    project: doc.project,
    name: doc.name,
    locale: doc.locale,
    currency: doc.currency,
    option,
    payment,
    amount,
    full: payment === "pix-full",
    signerEmail: charge.signerEmail,
    clientEmail: doc.email,
  };
  const token = sealToken("pay", p, 60);
  if (!token) return Response.json({ error: "not_configured" }, { status: 503 });
  const url = `${siteUrl(req)}/proposta/pagamento/${token}`;
  const mail = paymentRequestEmail(p, url);

  const to = [charge.signerEmail];
  if (isEmail(doc.email) && doc.email.toLowerCase() !== charge.signerEmail) to.push(doc.email);

  if (dryRun) {
    await dryRunSave("cobranca-cliente", to.join(", "), mail);
    return Response.json({ ok: true, url, dryRun: true });
  }
  try {
    await sendClientMail({ to, ...mail });
  } catch (err) {
    console.error("[proposta/cobranca] falha ao enviar:", err);
    return Response.json({ error: "send_failed" }, { status: 502 });
  }
  await updateLead(doc.code, {
    Etapa: "Contrato assinado",
    "Próxima ação": `Aguardar o pagamento de ${money(amount, doc.currency)}`,
  });
  return Response.json({ ok: true, url });
}
