import { updateLead } from "@/lib/crm";
import { isEmail, sendClientMail, sendSiteMail, smtpConfigured } from "@/lib/mail";
import { mpGetPayment, verifyMpSignature, type MpPayment } from "@/lib/mercadopago";
import { money } from "@/lib/proposal-doc";
import { dryRunSave, paymentConfirmedClientEmail, paymentConfirmedStudioEmail } from "@/lib/proposal-mail";
import { openToken, type PayPayload } from "@/lib/proposal-token";

export const runtime = "nodejs";

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

// Aviso do Mercado Pago de pagamento. Confirma sozinho: aprovado → e-mails e planilha em Ganho.
// O MP pode reenviar um aviso (sem resposta 200 em 22 s, ou atualização do pagamento), e sem banco não dá para
// deduplicar: um e-mail duplicado é raro e aceitável. Depois de validado, sempre 200 (exceto falha ao buscar o pagamento).
export async function POST(req: Request) {
  // Sem o segredo não dá para validar nada: 503 faz o MP reenviar depois, quando o ambiente estiver configurado.
  if (!process.env.MP_WEBHOOK_SECRET?.trim()) {
    console.error("[mp/webhook] MP_WEBHOOK_SECRET não configurado: aviso recusado");
    return Response.json({ error: "not_configured" }, { status: 503 });
  }

  const url = new URL(req.url);
  const body = obj(await req.json().catch(() => null));
  const data = obj(body.data);
  const dataId = url.searchParams.get("data.id") ?? (typeof data.id === "string" || typeof data.id === "number" ? String(data.id) : null);
  if (!verifyMpSignature(req.headers, dataId)) return Response.json({ error: "signature" }, { status: 401 });

  const type = url.searchParams.get("type") ?? url.searchParams.get("topic") ?? body.type ?? body.topic;
  if (type !== "payment" || !dataId) return Response.json({ ok: true });

  // Busca o pagamento no MP: o aviso não traz o status. Se a busca falhar, nada foi feito ainda: 500 faz o MP reenviar.
  let payment: MpPayment;
  try {
    payment = await mpGetPayment(dataId);
  } catch (err) {
    console.error("[mp/webhook] falha ao buscar o pagamento:", err instanceof Error ? err.message : err);
    return Response.json({ error: "mp" }, { status: 500 });
  }
  if (payment.status !== "approved") return Response.json({ ok: true });

  const token = typeof payment.metadata?.pay_token === "string" ? payment.metadata.pay_token : "";
  const p = token ? openToken<PayPayload>("pay", token) : null;
  if (!p) {
    console.error(`[mp/webhook] pagamento ${payment.id} aprovado sem pedido válido no metadata`);
    return Response.json({ ok: true });
  }
  if (payment.external_reference !== p.code) {
    console.error(`[mp/webhook] pagamento ${payment.id} com referência que não bate com o pedido ${p.code}`);
    return Response.json({ ok: true });
  }

  const method =
    payment.payment_method_id === "pix"
      ? "Pix"
      : `Cartão de crédito em ${payment.installments ?? 1}x`;
  const info = { paymentId: String(payment.id), method };
  const studio = paymentConfirmedStudioEmail(p, info);
  const client = paymentConfirmedClientEmail(p);
  const clientTo = [p.signerEmail];
  if (isEmail(p.clientEmail) && p.clientEmail.toLowerCase() !== p.signerEmail.toLowerCase()) clientTo.push(p.clientEmail);

  const dryRun = process.env.LEAD_DRY_RUN === "1";
  if (dryRun) {
    await dryRunSave("pago-mp-estudio", "estúdio", studio);
    await dryRunSave("pago-mp-cliente", clientTo.join(", "), client);
    return Response.json({ ok: true, dryRun: true });
  }
  if (!smtpConfigured()) {
    console.error("[mp/webhook] SMTP não configurado: confirmação não enviada, o MP reenvia depois");
    return Response.json({ error: "not_configured" }, { status: 503 });
  }

  try {
    await sendSiteMail({ ...studio, replyTo: isEmail(p.clientEmail) ? { address: p.clientEmail } : undefined });
  } catch (err) {
    console.error("[mp/webhook] falha ao avisar o estúdio:", err);
  }
  try {
    await sendClientMail({ to: clientTo, ...client });
  } catch (err) {
    console.error("[mp/webhook] falha ao confirmar ao cliente:", err);
  }
  await updateLead(
    p.code,
    { Etapa: "Ganho", "Próxima ação": "Marcar a chamada de alinhamento (45 min)" },
    `Pago pelo Mercado Pago: ${method}, ${money(p.amount, p.currency)}, id ${payment.id}`,
  );
  return Response.json({ ok: true });
}
