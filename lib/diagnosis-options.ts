// Respostas prontas do diagnóstico: para perguntas de resposta fechada, a tela mostra botões e a pessoa só clica.
// A IA termina a pergunta com [[opcoes:<id do campo>]]; os rótulos vêm daqui, nunca do modelo.
// Perguntas abertas (negócio, problema, público, referências, processo) ficam fora: pedem texto.
import type { Locale } from "@/lib/i18n";

export type DiagnosisOptions = { multi: boolean; items: Record<Locale, string[]> };

const one = (pt: string[], en: string[]): DiagnosisOptions => ({ multi: false, items: { pt, en } });
const many = (pt: string[], en: string[]): DiagnosisOptions => ({ multi: true, items: { pt, en } });

export const DIAGNOSIS_OPTIONS: Record<string, DiagnosisOptions> = {
  services: many(
    ["Marca nova", "Renovar a marca", "Site", "Landing page", "Redesign de site", "Sistema interno", "Ainda não sei"],
    ["New brand", "Brand refresh", "Website", "Landing page", "Website redesign", "Internal system", "Not sure yet"],
  ),
  current: many(
    ["Site", "Logo ou marca", "Redes sociais", "Materiais impressos", "Nada ainda"],
    ["Website", "Logo or brand", "Social media", "Printed materials", "Nothing yet"],
  ),
  deadline: one(
    ["O quanto antes", "Em até 1 mês", "Em 2 a 3 meses", "Sem data fixa"],
    ["As soon as possible", "Within 1 month", "In 2 to 3 months", "No fixed date"],
  ),
  decision: one(["Só eu", "Eu e sócio(s)", "Outra pessoa decide"], ["Just me", "Me and my partner(s)", "Someone else decides"]),
  source: one(["Google", "Instagram", "Indicação", "Anúncio", "LinkedIn"], ["Google", "Instagram", "Referral", "Ad", "LinkedIn"]),

  brand_name: one(["Já está definido", "Preciso de ajuda com o nome"], ["It's already set", "I need help with the name"]),
  brand_registry: one(
    ["Já é registrado", "Pedido em andamento", "Não é registrado", "Não sei"],
    ["Already registered", "Application in progress", "Not registered", "Not sure"],
  ),
  brand_availability: one(
    ["Já são meus", "Estão livres", "Algum já está ocupado", "Não verifiquei"],
    ["They're already mine", "They're available", "One is already taken", "I haven't checked"],
  ),
  brand_usage: many(
    ["Digital e redes", "Impresso", "Embalagem", "Fachada e sinalização", "Uniforme"],
    ["Digital and social", "Print", "Packaging", "Signage", "Uniforms"],
  ),
  brand_deliverables: many(
    ["Redes sociais", "Papelaria", "Apresentação", "Embalagem", "Sinalização", "Só logo e manual"],
    ["Social media", "Stationery", "Presentation", "Packaging", "Signage", "Just logo and guidelines"],
  ),
  identity_keep: many(
    ["Nome", "Cores", "Símbolo", "Pode mudar tudo"],
    ["Name", "Colours", "Symbol", "Everything can change"],
  ),
  brand_files: one(["Tenho os arquivos", "Não tenho", "Não sei"], ["I have the files", "I don't have them", "Not sure"]),

  site_goal: one(
    ["Pedir orçamento", "Comprar", "Agendar", "Entrar em contato", "Conhecer a empresa"],
    ["Request a quote", "Buy", "Book", "Get in touch", "Learn about the company"],
  ),
  site_pages: many(
    ["Início", "Sobre", "Serviços", "Portfólio", "Blog", "Contato"],
    ["Home", "About", "Services", "Portfolio", "Blog", "Contact"],
  ),
  site_visual: one(
    ["Limpo e direto", "Com animações e vídeo", "Com 3D e efeitos"],
    ["Clean and straightforward", "With animation and video", "With 3D and effects"],
  ),
  site_content: one(
    ["Eu forneço textos e fotos", "Preciso que o estúdio produza", "Tenho parte"],
    ["I'll provide copy and photos", "I need the studio to produce them", "I have some of it"],
  ),
  site_domain: one(
    ["Tenho e tenho o acesso", "Tenho, mas não sei quem tem o acesso", "Ainda não tenho"],
    ["I have it and the access", "I have it, but don't know who has access", "Not yet"],
  ),
  site_features: many(
    ["Formulário", "Agenda", "Pagamento", "Loja virtual", "Integração com CRM", "Nenhuma"],
    ["Forms", "Booking", "Payments", "Online shop", "CRM integration", "None"],
  ),
  site_languages: many(["Português", "Inglês", "Espanhol", "Francês"], ["Portuguese", "English", "Spanish", "French"]),
  site_maintenance: one(
    ["Eu ou minha equipe", "Prefiro que o estúdio cuide", "Ainda não sei"],
    ["Me or my team", "I'd rather the studio handle it", "Not sure yet"],
  ),
  site_email: one(["Sim", "Não"], ["Yes", "No"]),
  site_analytics: one(["Sim, temos acesso", "Não temos", "Não sei"], ["Yes, we have access", "We don't", "Not sure"]),
  site_hosting: one(
    ["Sim, e temos o acesso", "Sim, mas sem o acesso", "Não temos", "Não sei"],
    ["Yes, and we have access", "Yes, but without access", "We don't", "Not sure"],
  ),

  landing_action: one(
    ["Comprar", "Se cadastrar", "Entrar em contato", "Agendar"],
    ["Buy", "Sign up", "Get in touch", "Book"],
  ),
  landing_traffic: many(
    ["Anúncios no Meta", "Google Ads", "Instagram orgânico", "E-mail", "WhatsApp"],
    ["Meta ads", "Google Ads", "Organic Instagram", "Email", "WhatsApp"],
  ),
  landing_tracking: one(
    ["Já tenho configurado", "Preciso configurar", "Não preciso", "Não sei"],
    ["Already set up", "Needs setting up", "Not needed", "Not sure"],
  ),

  system_scope: one(["Só o design das telas", "Design e desenvolvimento"], ["Screen design only", "Design and development"]),
  system_modules: many(
    ["Cadastros", "Agenda", "Financeiro", "Estoque", "Relatórios", "Atendimento"],
    ["Records", "Scheduling", "Finance", "Inventory", "Reports", "Customer service"],
  ),
  system_devices: one(["Computador", "Celular", "Os dois"], ["Desktop", "Mobile", "Both"]),
  system_users: one(["Até 5 pessoas", "De 6 a 20", "De 21 a 100", "Mais de 100"], ["Up to 5 people", "6 to 20", "21 to 100", "More than 100"]),
  system_tools: many(["Planilhas", "Outro sistema", "WhatsApp", "Papel"], ["Spreadsheets", "Another system", "WhatsApp", "Paper"]),
  system_integrations: one(["Sim", "Não", "Não sei"], ["Yes", "No", "Not sure"]),
  system_data: one(["Sim", "Não", "Não sei"], ["Yes", "No", "Not sure"]),
  system_permissions: one(
    ["Sim, cada perfil é diferente", "Não, todos veem tudo", "Ainda não sei"],
    ["Yes, each role is different", "No, everyone sees everything", "Not sure yet"],
  ),
};

export const OPTIONS_MARKER_RE = /\[\[\s*opcoes\s*:\s*([a-z_]+)\s*\]\]/gi;

export function optionsFor(id: string, locale: Locale): { multi: boolean; items: string[] } | null {
  const o = DIAGNOSIS_OPTIONS[id];
  return o ? { multi: o.multi, items: o.items[locale] } : null;
}

// Último marcador válido do texto (o servidor já deixa no máximo um, no fim).
export function optionsInText(text: string): string | null {
  let found: string | null = null;
  for (const m of Array.from(text.matchAll(OPTIONS_MARKER_RE))) if (OPTION_IDS.includes(m[1].toLowerCase())) found = m[1].toLowerCase();
  return found;
}

// Servidor: tira marcadores de opções inválidos ou repetidos e deixa só o último válido, na última linha.
export function normalizeOptionsMarker(text: string): string {
  const id = optionsInText(text);
  const clean = text.replace(OPTIONS_MARKER_RE, "").replace(/[ \t]+\n/g, "\n").trimEnd();
  return id ? `${clean}\n[[opcoes:${id}]]` : clean;
}

// "budget" não está no catálogo: as faixas são geradas no servidor (lib/budget-options.ts) e chegam com a mensagem.
export const OPTION_IDS = [...Object.keys(DIAGNOSIS_OPTIONS), "budget"];

// Rede de segurança: o modelo às vezes pergunta um item fechado e esquece o marcador.
// Olha só a última pergunta da mensagem; a ordem define a prioridade quando ela junta dois itens.
const GUESS: [string, RegExp][] = [
  ["budget", /faixa de investimento|investimento em mente|quanto (pretende|quer) investir|investment range|budget/i],
  ["decision", /quem decide|decide a contrata|hiring decision|who (makes the|decides)/i],
  ["site_visual", /n[íi]vel de visual|level of visuals?/i],
  ["deadline", /para quando (voc[êe] )?precisa|when do you need/i],
];

export function guessOptions(text: string): string | null {
  const question = text.split(/(?<=[.!?])\s+/).filter((s) => s.trim().endsWith("?")).pop();
  if (!question) return null;
  return GUESS.find(([, re]) => re.test(question))?.[0] ?? null;
}
