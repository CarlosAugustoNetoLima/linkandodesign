// E-mails da página da proposta: o link ao cliente, o aceite (ao cliente e ao estúdio) e a dúvida.
// Texto simples + html com estilos inline, no estilo do e-mail do lead. Server only.
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { greetingName } from "@/lib/lead-proposal";
import { esc } from "@/lib/mail";
import type { AcceptInput, PartyKind, PaymentChoice } from "@/lib/proposal-accept";
import type { PayPayload } from "@/lib/proposal-token";
import {
  longDate,
  money,
  optionLabel,
  pixPrice,
  planAmounts,
  planLine,
  proposalCopy,
  proposalText,
  validUntil,
  type DocOption,
  type DocOptionName,
  type ProposalDoc,
} from "@/lib/proposal-doc";

export type Mail = { subject: string; text: string; html: string };

const FONT = "font-family:Arial,sans-serif;color:#17171a;max-width:640px";
const para = (t: string) => `<p style="margin:0 0 12px">${esc(t).replace(/\n/g, "<br>")}</p>`;
const paras = (t: string) => t.split("\n\n").map(para).join("");
const heading = (t: string) => `<h3 style="margin:24px 0 8px;font-size:16px">${esc(t)}</h3>`;
const page = (inner: string) => `<div style="${FONT}">${inner}</div>`;
const button = (href: string, label: string) =>
  `<p style="margin:20px 0"><a href="${esc(href)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#27272b;color:#eefb6e;font-weight:bold;text-decoration:none">${esc(label)}</a></p>`;

export const CONTRACT_LABEL: Record<PartyKind, string> = {
  pj: "PJ Brasil",
  pf: "Pessoa física Brasil (desistência em 7 dias, multa de 2%)",
  foreign: "Exterior (inglês, moeda da proposta, Wise)",
};

export function paymentLabel(payment: PaymentChoice, doc: ProposalDoc, price: number): string {
  if (payment === "pix-plan") return "Pix, conforme o plano";
  if (payment === "pix-full") return `Pix à vista com desconto: ${money(pixPrice(price, doc.cash?.pixPct ?? 0), "BRL")}`;
  if (payment === "card") return "Cartão de crédito";
  return "Transferência internacional (Wise)";
}

function chosen(doc: ProposalDoc, name: DocOptionName): DocOption {
  const o = doc.options.find((x) => x.name === name);
  if (!o) throw new Error(`opção fora da proposta: ${name}`);
  return o;
}

// Cobrança agora: a entrada do plano; no Pix à vista, o total com desconto.
export function chargeAmount(doc: ProposalDoc, o: DocOption, payment: PaymentChoice): number {
  if (payment === "pix-full" && doc.cash) return pixPrice(o.price, doc.cash.pixPct);
  return planAmounts(o.price, o.plan)[0]?.amount ?? o.price;
}

export function clientProposalEmail(doc: ProposalDoc, url: string): Mail {
  const L = proposalCopy(doc.locale);
  const en = doc.locale === "en";
  const hello = L.hello(greetingName(doc.name));
  const until = validUntil(doc);
  const intro = en
    ? `Your proposal for ${doc.project} is ready. The page below has the three options, the timeline and the terms; there you choose the option and fill in the details for the contract.`
    : `Sua proposta para ${doc.project} está pronta. Na página abaixo estão as três opções, o prazo e as condições; lá você escolhe a opção e preenche os dados para o contrato.`;
  const view = en ? "View the proposal" : "Ver a proposta";
  const summaryTitle = en ? "Options at a glance" : "Resumo das opções";
  const summary = doc.options.map((o) => `${optionLabel(o.name, doc.locale)}: ${money(o.price, doc.currency)}`);
  const validity = until
    ? en
      ? `The proposal is valid until ${longDate(until, doc.locale)}.`
      : `A proposta vale até ${longDate(until, doc.locale)}.`
    : "";
  const talk = en
    ? "If you'd rather talk first, there is a button at the end of the page."
    : "Se preferir conversar antes, há um botão no fim da página.";
  const closing = [validity, talk].filter(Boolean).join(" ");

  const text = [
    hello,
    intro,
    `${view}: ${url}`,
    `${summaryTitle}:\n${summary.map((s) => `- ${s}`).join("\n")}`,
    closing,
    L.sign,
  ].join("\n\n");
  const html = page(
    para(hello) +
      para(intro) +
      button(url, view) +
      para(`${summaryTitle}:`) +
      `<ul style="margin:0 0 12px;padding-left:20px">${summary.map((s) => `<li style="margin:2px 0">${esc(s)}</li>`).join("")}</ul>` +
      para(closing) +
      para(L.sign),
  );
  return { subject: L.subject(doc), text, html };
}

// E-mail ao estúdio com tudo que o cliente informou, em PT, e o anexo com a proposta.
// chargeUrl: link da cobrança (página /proposta/cobranca), ou null se não há PROPOSAL_SECRET.
export function acceptanceStudioEmail(doc: ProposalDoc, a: AcceptInput, chargeUrl: string | null): Mail {
  const o = chosen(doc, a.option);
  const price = money(o.price, doc.currency);
  const amount = money(chargeAmount(doc, o, a.payment), doc.currency);
  const what = a.payment === "pix-full" ? "pagamento à vista" : "entrada";
  const subject = `Proposta aceita: ${doc.project} — ${a.option} (${price})`;
  const kind = a.kind;
  const summary = [
    `Código: ${doc.code}`,
    `Cliente: ${doc.name || "sem nome"} · ${doc.email || "sem e-mail"}`,
    `Opção escolhida: ${a.option} (${price})`,
    `Plano completo: ${planLine(o, doc)}`,
    `Cobrar agora (${what}): ${amount}`,
    `Forma de pagamento: ${paymentLabel(a.payment, doc, o.price)}`,
    `Versão do contrato: ${CONTRACT_LABEL[kind]}`,
    a.noPortfolio
      ? "Portfólio: NÃO divulgar (cliente pediu no aceite) — incluir a cláusula de sigilo no contrato (cláusula 7.5)"
      : "Portfólio: pode mostrar",
  ];
  const data: [string, string][] = [
    ["Tipo", CONTRACT_LABEL[kind]],
    [kind === "pj" ? "Razão social" : kind === "pf" ? "Nome completo" : "Nome ou empresa", a.legalName],
    [kind === "pj" ? "CNPJ" : kind === "pf" ? "CPF" : "VAT/EIN", a.taxId || "—"],
    ["Endereço", a.address],
    ["Cidade", a.city],
    [kind === "foreign" ? "Estado ou região" : "UF", a.state || "—"],
    ["CEP", a.postalCode || "—"],
    ["País", a.country],
    ["Quem assina", a.signerName],
    ...(kind === "pj" ? [["CPF de quem assina", a.signerTaxId] as [string, string]] : []),
    ["E-mail para assinatura", a.signerEmail],
  ];
  const wise = a.payment === "wise";
  const how = wise ? "transferência pela Wise" : "Pix e cartão pelo Mercado Pago";
  const next = [
    `1. Preencha a versão ${CONTRACT_LABEL[kind]} do contrato (docs/contrato-modelo.md) com estes dados e a proposta abaixo como Anexo I.`,
    `2. Envie pelo Autentique para ${a.signerEmail}.`,
    wise
      ? `3. Quando o contrato estiver assinado, abra o link "Contrato assinado: enviar cobrança". O cliente recebe a página de pagamento (${how}); a confirmação você confere no app da Wise.`
      : `3. Quando o contrato estiver assinado, abra o link "Contrato assinado: enviar cobrança". O cliente recebe a página de pagamento (${how}) e a confirmação chega sozinha.`,
    wise
      ? `4. Quando o valor cair na conta, mude a etapa para Ganho e marque a chamada de alinhamento (45 min).`
      : `4. Com o pagamento confirmado, a planilha vai para Ganho; marque a chamada de alinhamento (45 min).`,
    ...(a.noPortfolio ? ["5. Ajustar a cláusula 7.5 do contrato: o cliente pediu sigilo de portfólio no aceite."] : []),
  ];
  const annex = proposalText(
    doc,
    greetingName(doc.name),
    doc.locale === "en"
      ? `Option chosen by the client: ${optionLabel(a.option, "en", false)}.`
      : `Opção escolhida pelo cliente: ${optionLabel(a.option, "pt", false)}.`,
  );
  const dataText = data.map(([k, v]) => `${k}: ${v}`).join("\n");

  const text = [
    `Proposta aceita: ${doc.project}`,
    summary.join("\n"),
    ...(chargeUrl ? [`Contrato assinado: enviar cobrança: ${chargeUrl}`] : []),
    `DADOS DO CONTRATO\n${dataText}`,
    `PRÓXIMOS PASSOS\n${next.join("\n")}`,
    `ANEXO I — PROPOSTA\n\n${annex}`,
  ].join("\n\n");
  const html = page(
    `<h2 style="margin:0 0 8px">${esc(`Proposta aceita: ${doc.project}`)}</h2>` +
      paras(summary.join("\n")) +
      (chargeUrl ? button(chargeUrl, "Contrato assinado: enviar cobrança") : "") +
      heading("Dados do contrato") +
      paras(dataText) +
      heading("Próximos passos") +
      paras(next.join("\n")) +
      heading("Anexo I — Proposta") +
      paras(annex),
  );
  return { subject, text, html };
}

// E-mail ao cliente confirmando a escolha. Vai também ao e-mail de assinatura, se for outro.
export function acceptanceClientEmail(doc: ProposalDoc, a: AcceptInput): Mail {
  const o = chosen(doc, a.option);
  const en = doc.locale === "en";
  const L = proposalCopy(doc.locale);
  const price = money(o.price, doc.currency);
  const amount = money(chargeAmount(doc, o, a.payment), doc.currency);
  const pay = a.payment === "pix-full";
  const label = optionLabel(a.option, doc.locale, false);
  const hello = L.hello(greetingName(doc.name));
  const way = { "pix-plan": "Pix", "pix-full": "Pix", card: en ? "credit card" : "cartão", wise: "Wise" }[a.payment];
  const subject = en ? `We received your choice: ${doc.project}` : `Recebemos sua escolha: ${doc.project}`;
  const body = en
    ? [
        hello,
        `We received your choice: the ${label} option, ${price}.`,
        `Next steps:\n1. The contract arrives at ${a.signerEmail} within 1 business day, for electronic signature.\n2. After signing, you get the payment page by email for the ${pay ? "one-time payment" : "down payment"} of ${amount}, by ${way}.\n3. Once the contract is signed and the ${pay ? "payment" : "down payment"} is made, we book a 45-minute video call to align the project before we start.`,
        ...(a.noPortfolio ? ["We've noted your request: the project will not appear in the studio's portfolio, and this goes into the contract."] : []),
        L.sign,
      ]
    : [
        hello,
        `Recebemos sua escolha: opção ${label}, ${price}.`,
        `Próximos passos:\n1. O contrato chega em ${a.signerEmail} em até 1 dia útil, para assinatura eletrônica.\n2. Depois da assinatura, você recebe por e-mail a página para pagar ${pay ? "o pagamento à vista" : "a entrada"} de ${amount}, por ${way}.\n3. Com o contrato assinado e ${pay ? "o pagamento à vista feito" : "a entrada paga"}, marcamos 45 minutos por vídeo para alinhar o projeto antes de começar.`,
        ...(a.noPortfolio ? ["Registramos o seu pedido: o projeto não vai aparecer no portfólio do estúdio, e isso entra no contrato."] : []),
        L.sign,
      ];
  const text = body.join("\n\n");
  return { subject, text, html: page(paras(text)) };
}

// E-mail ao cliente com a página de pagamento da entrada (ou do pagamento à vista), depois do contrato assinado.
export function paymentRequestEmail(p: PayPayload, url: string): Mail {
  const en = p.locale === "en";
  const L = proposalCopy(p.locale);
  const amount = money(p.amount, p.currency);
  const way = en
    ? { "pix-plan": "Pix", "pix-full": "Pix", card: "credit card", wise: "Wise transfer" }[p.payment]
    : { "pix-plan": "Pix", "pix-full": "Pix", card: "cartão de crédito", wise: "transferência pela Wise" }[p.payment];
  const hello = L.hello(greetingName(p.name));
  const subject = en
    ? p.full
      ? `Payment: ${p.project}`
      : `Down payment: ${p.project}`
    : p.full
      ? `Pagamento: ${p.project}`
      : `Pagamento da entrada: ${p.project}`;
  const intro = en
    ? `The contract is signed. The page below has the ${p.full ? "one-time payment" : "down payment"} of ${amount} by ${way}.`
    : `O contrato está assinado. Na página abaixo está o pagamento ${p.full ? `à vista de ${amount}` : `da entrada de ${amount}`} por ${way}.`;
  const cta = en ? (p.full ? "Pay" : "Pay the down payment") : p.full ? "Pagar" : "Pagar a entrada";
  const closing = en
    ? "Once the payment is confirmed, we book a 45-minute video call to align the project before we start."
    : "Com o pagamento confirmado, marcamos 45 minutos por vídeo para alinhar o projeto antes de começar.";
  const text = [hello, intro, `${cta}: ${url}`, closing, L.sign].join("\n\n");
  const html = page(para(hello) + para(intro) + button(url, cta) + para(closing) + para(L.sign));
  return { subject, text, html };
}

// Aviso ao estúdio de que o cliente disse que pagou (botão "Já paguei", só na Wise). Em PT.
export function paidNoticeStudioEmail(p: PayPayload): Mail {
  const amount = money(p.amount, p.currency);
  const way = "transferência pela Wise";
  const app = "Wise";
  const what = p.full ? "pagamento à vista" : "entrada";
  const subject = `Cliente avisou pagamento: ${p.project} (${amount})`;
  const summary = [
    `Código: ${p.code}`,
    `Cliente: ${p.name || "sem nome"} · ${p.clientEmail || "sem e-mail"}`,
    `Opção: ${p.option}`,
    `Forma: ${way}`,
    `Valor (${what}): ${amount}`,
  ].join("\n");
  const note = `Confira no ${app} antes de mudar a etapa para Ganho.`;
  const text = [`Cliente avisou que pagou: ${p.project}`, summary, note].join("\n\n");
  const html = page(`<h2 style="margin:0 0 8px">${esc(`Cliente avisou que pagou: ${p.project}`)}</h2>` + paras(summary) + para(note));
  return { subject, text, html };
}

// Pagamento aprovado pelo Mercado Pago (webhook). Ao estúdio, em PT: a planilha vai para Ganho e o próximo passo é a chamada.
export function paymentConfirmedStudioEmail(p: PayPayload, info: { paymentId: string; method: string }): Mail {
  const amount = money(p.amount, p.currency);
  const subject = `Pagamento confirmado: ${p.project} (${amount})`;
  const summary = [
    `Código: ${p.code}`,
    `Cliente: ${p.name || "sem nome"} · ${p.clientEmail || "sem e-mail"}`,
    `Opção: ${p.option}`,
    `Forma: ${info.method}`,
    `Valor (${p.full ? "pagamento à vista" : "entrada"}): ${amount}`,
    `Id do pagamento no Mercado Pago: ${info.paymentId}`,
  ].join("\n");
  const next = "Próximo passo: marcar a chamada de alinhamento (45 min).";
  const text = [`Pagamento confirmado: ${p.project}`, summary, next].join("\n\n");
  const html = page(`<h2 style="margin:0 0 8px">${esc(`Pagamento confirmado: ${p.project}`)}</h2>` + paras(summary) + para(next));
  return { subject, text, html };
}

// Confirmação automática ao cliente, depois do pagamento aprovado. PT ou EN pelo locale da página.
export function paymentConfirmedClientEmail(p: PayPayload): Mail {
  const en = p.locale === "en";
  const L = proposalCopy(p.locale);
  const amount = money(p.amount, p.currency);
  const hello = L.hello(greetingName(p.name));
  const subject = en ? `Payment received: ${p.project}` : `Pagamento recebido: ${p.project}`;
  const body = en
    ? `We received the payment of ${amount}. In the next business days we'll contact you to schedule the 45-minute alignment call, before the project starts.`
    : `Recebemos o pagamento de ${amount}. Nos próximos dias úteis entramos em contato para marcar a chamada de alinhamento de 45 minutos, antes de começar o projeto.`;
  const text = [hello, body, L.sign].join("\n\n");
  return { subject, text, html: page(para(hello) + para(body) + para(L.sign)) };
}

// Dúvida (ou pedido de conversa) do cliente, vinda da página da proposta. Ao estúdio, em PT.
export function questionStudioEmail(doc: ProposalDoc, message: string, call: boolean): Mail {
  const until = validUntil(doc);
  const expired = until ? until.getTime() < Date.now() : false;
  const subject = `Dúvida na proposta: ${doc.project}${call ? " (pediu conversa de 15 min)" : ""}`;
  const validity = until ? `${expired ? "vencida em" : "vale até"} ${longDate(until, "pt")}` : "sem data de emissão";
  const summary = [
    `Cliente: ${doc.name || "sem nome"}`,
    `E-mail: ${doc.email || "sem e-mail"}`,
    `Código: ${doc.code}`,
    `Pediu conversa de 15 min: ${call ? "sim" : "não"}`,
    `Validade: ${validity}`,
  ].join("\n");
  const msg = `Mensagem:\n${message || "(sem mensagem; pediu só a conversa)"}`;
  const text = [`Dúvida na proposta: ${doc.project}`, summary, msg].join("\n\n");
  const html = page(`<h2 style="margin:0 0 8px">${esc(`Dúvida na proposta: ${doc.project}`)}</h2>` + paras(summary) + paras(msg));
  return { subject, text, html };
}

// Teste sem envio (LEAD_DRY_RUN=1): grava o e-mail em LEAD_DRY_RUN_DIR, como a rota do lead.
export async function dryRunSave(name: string, to: string, mail: Mail): Promise<void> {
  const dir = process.env.LEAD_DRY_RUN_DIR || join(tmpdir(), "linkando-lead");
  const base = join(dir, `${Date.now()}-${name}`);
  await mkdir(dir, { recursive: true });
  await writeFile(`${base}.txt`, `Para: ${to}\nAssunto: ${mail.subject}\n\n${mail.text}`);
  await writeFile(`${base}.html`, mail.html);
  console.log(`[proposta] LEAD_DRY_RUN: e-mail gravado em ${base}.txt (nada foi enviado)`);
}
