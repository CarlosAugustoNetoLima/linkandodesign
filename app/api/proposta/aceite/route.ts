import { updateLead } from "@/lib/crm";
import { isEmail, makeLimiter, sendClientMail, sendSiteMail, smtpConfigured } from "@/lib/mail";
import { money, validUntil, type ProposalDoc } from "@/lib/proposal-doc";
import { validateAccept } from "@/lib/proposal-accept";
import { acceptanceClientEmail, acceptanceStudioEmail, CONTRACT_LABEL, dryRunSave, paymentLabel } from "@/lib/proposal-mail";
import { openToken, sealToken, siteUrl, type ChargePayload } from "@/lib/proposal-token";
import { allowedOrigin, oversized } from "@/lib/request-guard";

export const runtime = "nodejs";

const tooMany = makeLimiter(10, 60 * 60 * 1000);

// O cliente escolhe a opção e preenche os dados do contrato. Vai ao estúdio e ao cliente; nada vai à planilha com CPF/CNPJ.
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

  const doc = typeof b.token === "string" ? openToken<ProposalDoc>("client", b.token) : null;
  if (!doc) return Response.json({ error: "invalid" }, { status: 400 });
  const until = validUntil(doc);
  if (until && until.getTime() < Date.now()) return Response.json({ error: "expired" }, { status: 410 });

  const v = validateAccept(body, doc.currency);
  if (!v.ok) return Response.json({ error: "fields", errors: v.errors }, { status: 422 });
  const a = v.value;

  const dryRun = process.env.LEAD_DRY_RUN === "1";
  if (!dryRun && !smtpConfigured()) return Response.json({ error: "not_configured" }, { status: 503 });

  // Link da cobrança para o Carlos abrir quando o contrato for assinado (vale 120 dias).
  const chargeToken = sealToken("charge", { doc, option: a.option, payment: a.payment, kind: a.kind, signerName: a.signerName, signerEmail: a.signerEmail } satisfies ChargePayload, 120);
  const chargeUrl = chargeToken ? `${siteUrl(req)}/proposta/cobranca/${chargeToken}` : null;
  const studio = acceptanceStudioEmail(doc, a, chargeUrl);
  const client = acceptanceClientEmail(doc, a);
  const to = [a.signerEmail];
  if (isEmail(doc.email) && doc.email.toLowerCase() !== a.signerEmail) to.push(doc.email);

  if (dryRun) {
    await dryRunSave("aceite-estudio", "estúdio", studio);
    await dryRunSave("aceite-cliente", to.join(", "), client);
    return Response.json({ ok: true, dryRun: true });
  }
  const [studioRes, clientRes] = await Promise.allSettled([
    sendSiteMail({ ...studio, replyTo: { address: a.signerEmail } }),
    sendClientMail({ to, ...client }),
  ]);
  if (clientRes.status === "rejected") console.error("[proposta/aceite] falha ao enviar ao cliente:", clientRes.reason);
  if (studioRes.status === "rejected") {
    console.error("[proposta/aceite] falha ao enviar ao estúdio:", studioRes.reason);
    return Response.json({ error: "send_failed" }, { status: 502 });
  }
  const price = doc.options.find((o) => o.name === a.option)?.price ?? 0;
  await updateLead(
    doc.code,
    { Etapa: "Proposta aceita", "Próxima ação": "Enviar contrato pelo Autentique" },
    `Escolheu ${a.option} (${money(price, doc.currency)}), pagamento ${paymentLabel(a.payment, doc, price)}, contrato ${CONTRACT_LABEL[a.kind]}${a.noPortfolio ? ". Portfólio: não divulgar" : ""}`,
  );
  return Response.json({ ok: true });
}
