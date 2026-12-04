// Proposta em formato estruturado: a página /proposta, o e-mail ao cliente e o bloco de texto do lead saem daqui.
// Sem env nem dependência de servidor: pode ser importado por componente de cliente.
import type { Locale } from "@/lib/i18n";

export type DocCurrency = "BRL" | "EUR" | "USD";
export type DocOptionName = "Essencial" | "Recomendado" | "Completo";

export type DocOption = {
  name: DocOptionName;
  price: number; // na moeda do cliente
  summary?: string; // 1 frase curta: para quem é a opção (v2)
  scope: string; // texto corrido (v1; em v2 só reserva para o e-mail)
  deadline: string;
  plan: { label: string; pct: number }[];
};

// Linha da comparação: o que entra em cada opção. values na ordem de options: "✓", "—" ou quantidade curta ("5 páginas").
export type CompareRow = { label: string; values: string[] };

export type ProposalDoc = {
  v: 1 | 2;
  code: string;
  locale: Locale;
  name: string;
  email: string;
  project: string;
  issued: string; // ISO; vazio até o Carlos aprovar o envio
  validDays: number;
  currency: DocCurrency;
  urgencyPct: number | null;
  understanding: string;
  scope: string[];
  options: DocOption[];
  differences: string;
  compare?: CompareRow[]; // v2
  deadline: string;
  factors: (string | { label: string; effect: string })[]; // propostas antigas (v1: texto; v2: label e efeito); a geração atual grava []
  portfolio?: "allowed" | "asked-private"; // v2: o padrão do contrato é poder mostrar; o sigilo só vale se o cliente marcar no aceite
  cash: { pixPct: number; cardNoInterest: number; cardWithInterest: number } | null; // null: cliente no exterior
  contract: string[];
};

export function money(amount: number, currency: DocCurrency): string {
  const symbol = currency === "BRL" ? "R$" : currency === "EUR" ? "€" : "US$";
  // US$ com vírgula de milhar (leitor americano); R$ e € com ponto.
  return `${symbol} ${Math.round(amount).toLocaleString(currency === "USD" ? "en-US" : "pt-BR")}`;
}

export function planAmounts(price: number, plan: DocOption["plan"]): { label: string; pct: number; amount: number }[] {
  const parts = plan.map((p) => ({ ...p, amount: Math.round((price * p.pct) / 100) }));
  if (parts.length) parts[parts.length - 1].amount = price - parts.slice(0, -1).reduce((s, p) => s + p.amount, 0);
  return parts;
}

export function pixPrice(price: number, pixPct: number): number {
  return Math.round((price * (100 - pixPct)) / 100);
}

export function validUntil(doc: ProposalDoc): Date | null {
  if (!doc.issued) return null;
  const d = new Date(doc.issued);
  d.setDate(d.getDate() + doc.validDays);
  return d;
}

export function longDate(d: Date, locale: Locale): string {
  return d.toLocaleDateString(locale === "pt" ? "pt-BR" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });
}

export function optionLabel(name: DocOptionName, locale: Locale, suggested = true): string {
  if (locale === "pt") return name === "Recomendado" && suggested ? "Recomendado (sugerido)" : name;
  const en = { Essencial: "Essential", Recomendado: "Recommended", Completo: "Complete" } as const;
  return name === "Recomendado" && suggested ? "Recommended (suggested)" : en[name];
}

export function proposalCopy(locale: Locale) {
  return locale === "pt"
    ? {
        title: (d: ProposalDoc) => `Proposta para ${d.name || "você"}: ${d.project}`,
        hello: (first: string) => (first ? `Olá, ${first}!` : "Olá!"),
        intro: "Agradeço pela conversa no diagnóstico do Linkando Design. Segue a proposta para o seu projeto, com três opções.",
        h: {
          understanding: "Entendimento do projeto",
          scope: "Escopo e entregáveis (opção Recomendado)",
          options: "Opções",
          deadline: "Prazo estimado",
          payment: "Condições de pagamento",
          contract: "Contrato",
          next: "Próximo passo",
        },
        estimated: "Prazo estimado",
        urgency: (p: number) => `Os valores incluem taxa de urgência de ${p}%, porque o prazo pedido é menor que a faixa típica deste tipo de projeto.`,
        deadlineNote: "Os prazos contam a partir do início efetivo do projeto (contrato assinado, entrada paga e materiais entregues).",
        and: "e",
        entry: "A entrada é paga depois da assinatura do contrato, pela página de pagamento enviada por e-mail, e pode ser maior que a indicada, nunca menor.",
        foreign: "Pagamento por transferência internacional (Wise ou transferência bancária) na moeda da proposta.",
        pix: (pct: number, totals: string) => `Pix à vista: ${pct}% de desconto sobre o total (${totals}).`,
        card: (a: number, b: number) => `Parcelamento só no cartão de crédito: até ${a}x sem juros ou até ${b}x com os juros da operadora.`,
        methods: "Formas de pagamento: Pix ou cartão de crédito.",
        sign: "Um abraço,\nCarlos Lima\nLinkando Design",
        subject: (d: ProposalDoc) => `Proposta Linkando Design: ${d.project}`,
      }
    : {
        title: (d: ProposalDoc) => `Proposal for ${d.name || "you"}: ${d.project}`,
        hello: (first: string) => (first ? `Hi ${first},` : "Hi,"),
        intro: "Thank you for the conversation in the Linkando Design diagnosis. Here is the proposal for your project, with three options.",
        h: {
          understanding: "Project understanding",
          scope: "Scope and deliverables (Recommended option)",
          options: "Options",
          deadline: "Estimated timeline",
          payment: "Payment terms",
          contract: "Contract",
          next: "Next step",
        },
        estimated: "Estimated timeline",
        urgency: (p: number) => `Prices include a ${p}% rush fee, because the requested timeline is shorter than the typical range for this type of project.`,
        deadlineNote: "Timelines count from the actual start of the project (contract signed, down payment made and materials delivered).",
        and: "and",
        entry: "The down payment is made after the contract is signed, on the payment page sent by email, and can be larger than indicated, never smaller.",
        foreign: "Payment by international transfer (Wise or bank transfer) in the proposal currency.",
        pix: (pct: number, totals: string) => `Pix upfront: ${pct}% discount on the total (${totals}).`,
        card: (a: number, b: number) => `Instalments by credit card only: up to ${a} interest-free or up to ${b} with the card issuer's interest.`,
        methods: "Payment methods: Pix or credit card.",
        sign: "Best regards,\nCarlos Lima\nLinkando Design",
        subject: (d: ProposalDoc) => `Linkando Design proposal: ${d.project}`,
      };
}

const joinList = (xs: string[], and: string) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} ${and} ${xs[xs.length - 1]}` : xs[0] ?? "");

export function planLine(o: DocOption, doc: ProposalDoc): string {
  const L = proposalCopy(doc.locale);
  const parts = planAmounts(o.price, o.plan).map((p) => `${p.pct}% (${money(p.amount, doc.currency)}) ${p.label}`);
  return `${optionLabel(o.name, doc.locale, false)} (${money(o.price, doc.currency)}): ${joinList(parts, L.and)}.`;
}

export function paymentLines(doc: ProposalDoc): string[] {
  const L = proposalCopy(doc.locale);
  const c = doc.cash;
  return [
    ...doc.options.map((o) => planLine(o, doc)),
    L.entry,
    ...(c
      ? [
          L.pix(c.pixPct, doc.options.map((o) => `${optionLabel(o.name, doc.locale, false)} ${money(pixPrice(o.price, c.pixPct), "BRL")}`).join(", ")),
          L.card(c.cardNoInterest, c.cardWithInterest),
          L.methods,
        ]
      : [L.foreign]),
  ];
}

export function optionText(o: DocOption, doc: ProposalDoc): string {
  const L = proposalCopy(doc.locale);
  return `${optionLabel(o.name, doc.locale)}: ${money(o.price, doc.currency)}\n${o.summary || (doc.v === 2 ? "" : o.scope)}${o.deadline ? ` ${L.estimated}: ${o.deadline}.` : ""}`.replace(/\.\./g, ".");
}

// Tabela de comparação em texto: uma linha por entregável, na ordem das opções.
function compareLines(doc: ProposalDoc): string[] {
  return (doc.compare ?? []).map(
    (r) => `- ${r.label}: ${doc.options.map((o, i) => `${optionLabel(o.name, doc.locale, false)} ${r.values[i] ?? "—"}`).join(" · ")}`,
  );
}

// Texto corrido da proposta (bloco de cópia do e-mail do lead). greeting: primeiro nome já tratado.
export function proposalText(doc: ProposalDoc, greeting: string, next: string): string {
  const L = proposalCopy(doc.locale);
  const head = (t: string) => t.toUpperCase();
  const bullets = (xs: string[]) => xs.map((x) => `- ${x}`).join("\n");
  const scope = doc.scope.map((line, i) => `${String(i + 1).padStart(2, "0")} ${line}`);
  return [
    L.title(doc),
    `${L.hello(greeting)}\n\n${L.intro}`,
    `${head(L.h.understanding)}\n${doc.understanding}`,
    `${head(L.h.scope)}\n${scope.join("\n")}`,
    `${head(L.h.options)}\n${doc.options.map((o) => optionText(o, doc)).join("\n\n")}${doc.differences ? `\n\n${doc.differences}` : ""}${doc.urgencyPct ? `\n\n${L.urgency(doc.urgencyPct)}` : ""}`,
    ...(doc.compare?.length
      ? [`${doc.locale === "pt" ? "O QUE ENTRA EM CADA OPÇÃO" : "WHAT EACH OPTION INCLUDES"}\n${compareLines(doc).join("\n")}`]
      : []),
    `${head(L.h.deadline)}\n${doc.deadline ? `${doc.deadline} ` : ""}${L.deadlineNote}`,
    `${head(L.h.payment)}\n${bullets(paymentLines(doc))}`,
    `${head(L.h.contract)}\n${bullets(doc.contract)}`,
    `${head(L.h.next)}\n${next}`,
    L.sign,
  ].join("\n\n");
}
