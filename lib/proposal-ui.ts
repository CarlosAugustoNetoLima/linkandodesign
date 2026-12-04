// Textos da página /proposta (cliente) e do formulário de aceite. O idioma é o do doc da proposta.
import type { Locale } from "@/lib/i18n";
import type { AcceptError } from "@/lib/proposal-accept";

export type ProposalUi = {
  metaTitle: string;
  label: string;
  forLine: string;
  expired: string;
  invalidTitle: string;
  invalidText: string;
  suggestedTag: string;
  choose: string;
  chosen: string;
  contractTitle: string;
  contractText: string;
  optionField: string;
  kindField: string;
  kindPj: string;
  kindPf: string;
  optional: string;
  entry: string;
  paymentTable: { option: string; total: string; pix: string };
  compareTitle: string;
  included: string;
  notIncluded: string;
  noPortfolio: string;
  noPortfolioHelp: string;
  noPortfolioSummary: string;
  fields: {
    legalNamePj: string;
    legalNamePf: string;
    legalNameForeign: string;
    taxIdPj: string;
    taxIdPf: string;
    taxIdForeign: string;
    address: string;
    city: string;
    state: string;
    stateForeign: string;
    postalCode: string;
    country: string;
    signerName: string;
    signerTaxId: string;
    signerEmail: string;
  };
  payment: { title: string; pixPlan: string; pixFull: string; card: string; wise: string };
  summary: string;
  agree: string;
  privacy: string;
  submit: string;
  sending: string;
  successTitle: string;
  successText: string;
  errors: Record<AcceptError, string> & { generic: string; expiredSubmit: string };
  question: {
    title: string;
    renewTitle: string;
    text: string;
    renewDefault: string;
    message: string;
    call: string;
    submit: string;
    success: string;
    error: string;
  };
  pay: {
    metaTitle: string;
    label: string;
    optionLine: string;
    entryKind: string;
    fullKind: string;
    copy: string;
    copied: string;
    mpNote: string;
    mpUnavailable: string;
    mpError: string;
    wiseMissing: string;
    wiseReference: string;
    paidWise: string;
    sending: string;
    paidDone: string;
    paidError: string;
    backHome: string;
  };
};

export const proposalUi: Record<Locale, ProposalUi> = {
  pt: {
    metaTitle: "Proposta · Linkando Design",
    label: "Proposta",
    forLine: "Para {name} · enviada em {issued} · válida até {until}",
    expired: "Esta proposta venceu em {date}. Os valores podem ter mudado: peça a atualização no fim da página.",
    invalidTitle: "Link inválido ou vencido",
    invalidText: "Peça um link novo respondendo o e-mail da proposta.",
    suggestedTag: "Sugerida",
    choose: "Escolher {option}",
    chosen: "Escolhida",
    contractTitle: "Dados para o contrato",
    contractText:
      "Escolha a opção e preencha os dados. O contrato chega por e-mail para assinatura eletrônica. Depois da assinatura, a entrada é cobrada por e-mail.",
    optionField: "Opção",
    kindField: "Contratante",
    kindPj: "Empresa (CNPJ)",
    kindPf: "Pessoa física (CPF)",
    optional: "Opcional",
    entry: "Entrada de {amount} depois da assinatura",
    paymentTable: { option: "Opção", total: "Total", pix: "Pix à vista (−{pct}%)" },
    compareTitle: "O que entra em cada opção",
    included: "Incluído",
    notIncluded: "Não incluído",
    noPortfolio: "Não quero que este projeto apareça no portfólio do estúdio.",
    noPortfolioHelp: "Se marcar, isso entra como cláusula no contrato. Sem marcar, o estúdio pode mostrar o projeto depois de publicado.",
    noPortfolioSummary: "Portfólio: este projeto não aparece no portfólio do estúdio.",
    fields: {
      legalNamePj: "Razão social",
      legalNamePf: "Nome completo",
      legalNameForeign: "Nome completo ou empresa",
      taxIdPj: "CNPJ",
      taxIdPf: "CPF",
      taxIdForeign: "Tax ID (VAT, EIN…)",
      address: "Endereço (rua, número e complemento)",
      city: "Cidade",
      state: "UF",
      stateForeign: "Estado / região",
      postalCode: "CEP",
      country: "País",
      signerName: "Nome de quem assina",
      signerTaxId: "CPF de quem assina",
      signerEmail: "E-mail para assinar o contrato",
    },
    payment: {
      title: "Pagamento",
      pixPlan: "Pix, conforme o plano (entrada de {entry} depois da assinatura)",
      pixFull: "Pix, total à vista com {pct}% de desconto: {total}",
      card: "Cartão de crédito, até {n}x sem juros",
      wise: "Transferência internacional pela Wise, em {currency}.",
    },
    summary: "Opção {option}: {total}. Entrada depois da assinatura: {entry}.",
    agree: "Li a proposta e concordo com as condições acima. Sei que o contrato chega por e-mail para assinatura eletrônica.",
    privacy: "Usamos estes dados só para o contrato e a cobrança.",
    submit: "Confirmar escolha",
    sending: "Enviando…",
    successTitle: "Escolha recebida",
    successText:
      "O contrato chega em {email} em até 1 dia útil, para assinatura eletrônica. Depois da assinatura, você recebe por e-mail a página para pagar a entrada. Com a entrada paga, marcamos 45 minutos por vídeo para alinhar o projeto antes de começar.",
    errors: {
      required: "Preencha este campo.",
      cpf: "CPF inválido.",
      cnpj: "CNPJ inválido.",
      email: "E-mail inválido.",
      cep: "CEP com 8 números.",
      uf: "Use a sigla do estado, como SP.",
      payment: "Escolha a forma de pagamento.",
      agree: "Marque para confirmar.",
      option: "Escolha uma opção.",
      generic: "Não foi possível enviar agora. Tente de novo em alguns minutos ou responda o e-mail da proposta.",
      expiredSubmit: "A proposta venceu. Peça a atualização no fim da página.",
    },
    question: {
      title: "Prefere conversar antes?",
      renewTitle: "Pedir a proposta atualizada",
      text: "Mande sua dúvida. Se quiser, marcamos 15 minutos por vídeo.",
      renewDefault: "Quero a proposta atualizada.",
      message: "Mensagem",
      call: "Quero uma conversa de 15 minutos por vídeo",
      submit: "Enviar",
      success: "Recebido. O Carlos responde por e-mail em até 1 dia útil.",
      error: "Escreva a mensagem ou marque a conversa.",
    },
    pay: {
      metaTitle: "Pagamento · Linkando Design",
      label: "Pagamento",
      optionLine: "Opção {option} · {kind}",
      entryKind: "Entrada",
      fullKind: "Pagamento à vista",
      copy: "Copiar",
      copied: "Copiado",
      mpNote: "Assim que o pagamento for aprovado, você recebe a confirmação por e-mail.",
      mpUnavailable: "O pagamento chega por e-mail.",
      mpError: "Não foi possível processar o pagamento agora. Tente de novo em instantes.",
      wiseMissing: "Os dados da transferência chegam por e-mail.",
      wiseReference: "Referência",
      paidWise: "Já fiz a transferência",
      sending: "Enviando…",
      paidDone: "Recebemos o aviso. Quando o valor cair na conta, confirmamos por e-mail e marcamos a chamada de alinhamento.",
      paidError: "Não foi possível avisar agora. Tente de novo em alguns minutos ou responda o e-mail.",
      backHome: "Voltar ao site",
    },
  },
  en: {
    metaTitle: "Proposal · Linkando Design",
    label: "Proposal",
    forLine: "For {name} · sent on {issued} · valid until {until}",
    expired: "This proposal expired on {date}. Prices may have changed: ask for an update at the end of the page.",
    invalidTitle: "Invalid or expired link",
    invalidText: "Ask for a new link by replying to the proposal email.",
    suggestedTag: "Suggested",
    choose: "Choose {option}",
    chosen: "Selected",
    contractTitle: "Details for the contract",
    contractText:
      "Choose the option and fill in the details. The contract arrives by email for electronic signature. After signing, the down payment is requested by email.",
    optionField: "Option",
    kindField: "Contracting party",
    kindPj: "Company (CNPJ)",
    kindPf: "Individual (CPF)",
    optional: "Optional",
    entry: "{amount} down payment after signing",
    paymentTable: { option: "Option", total: "Total", pix: "Upfront Pix (−{pct}%)" },
    compareTitle: "What each option includes",
    included: "Included",
    notIncluded: "Not included",
    noPortfolio: "I don't want this project to appear in the studio's portfolio.",
    noPortfolioHelp: "If ticked, this becomes a contract clause. If not, the studio may show the project once it's live.",
    noPortfolioSummary: "Portfolio: this project will not appear in the studio's portfolio.",
    fields: {
      legalNamePj: "Company legal name",
      legalNamePf: "Full name",
      legalNameForeign: "Full name or company name",
      taxIdPj: "CNPJ (Brazilian company ID)",
      taxIdPf: "CPF (Brazilian individual ID)",
      taxIdForeign: "Tax ID (VAT, EIN…)",
      address: "Address (street, number, unit)",
      city: "City",
      state: "UF (Brazilian state)",
      stateForeign: "State / region",
      postalCode: "Postal code (CEP)",
      country: "Country",
      signerName: "Name of the person signing",
      signerTaxId: "CPF of the person signing",
      signerEmail: "Email to sign the contract",
    },
    payment: {
      title: "Payment",
      pixPlan: "Pix, according to the plan (down payment of {entry} after signing)",
      pixFull: "Pix, full amount upfront with {pct}% discount: {total}",
      card: "Credit card, up to {n}x interest-free",
      wise: "International transfer through Wise, in {currency}.",
    },
    summary: "{option} option: {total}. Down payment after signing: {entry}.",
    agree: "I have read the proposal and agree to the terms above. I understand the contract arrives by email for electronic signature.",
    privacy: "We use these details only for the contract and the payment.",
    submit: "Confirm choice",
    sending: "Sending…",
    successTitle: "Choice received",
    successText:
      "The contract arrives at {email} within 1 business day, for electronic signature. After signing, you get the payment page by email for the down payment. With the down payment made, we book a 45-minute video call to align the project before we start.",
    errors: {
      required: "Fill in this field.",
      cpf: "Invalid CPF.",
      cnpj: "Invalid CNPJ.",
      email: "Invalid email.",
      cep: "Postal code with 8 digits.",
      uf: "Use the state code, like SP.",
      payment: "Choose how to pay.",
      agree: "Tick to confirm.",
      option: "Choose an option.",
      generic: "Could not send right now. Try again in a few minutes or reply to the proposal email.",
      expiredSubmit: "The proposal has expired. Ask for an update at the end of the page.",
    },
    question: {
      title: "Rather talk first?",
      renewTitle: "Ask for an updated proposal",
      text: "Send your question. If you like, we can book a 15-minute video call.",
      renewDefault: "I'd like an updated proposal.",
      message: "Message",
      call: "I'd like a 15-minute video call",
      submit: "Send",
      success: "Received. Carlos replies by email within 1 business day.",
      error: "Write the message or tick the call option.",
    },
    pay: {
      metaTitle: "Payment · Linkando Design",
      label: "Payment",
      optionLine: "Option {option} · {kind}",
      entryKind: "Down payment",
      fullKind: "One-time payment",
      copy: "Copy",
      copied: "Copied",
      mpNote: "As soon as the payment is approved, you get the confirmation by email.",
      mpUnavailable: "The payment arrives by email.",
      mpError: "We could not process the payment right now. Try again in a moment.",
      wiseMissing: "The transfer details arrive by email.",
      wiseReference: "Reference",
      paidWise: "I've made the transfer",
      sending: "Sending…",
      paidDone: "We received your notice. Once the amount reaches our account, we confirm by email and book the alignment call.",
      paidError: "Could not send the notice right now. Try again in a few minutes or reply to the email.",
      backHome: "Back to the website",
    },
  },
};

// Preenche {chave} no texto. Chave sem valor fica como está.
export function fill(text: string, vars: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) => (key in vars ? String(vars[key]) : match));
}
