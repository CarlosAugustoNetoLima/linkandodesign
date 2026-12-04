// Faixas de orçamento do diagnóstico. Server only: as bordas vêm de PRICING_BASE (valores privados, fora do git).
import type { Locale } from "@/lib/i18n";
import { currencyFactor, loadBase, type Currency } from "@/lib/pricing-base";

// Países da zona do euro (AD, MC, SM, VA, ME e XK usam euro sem fazer parte da UE).
const EURO_COUNTRIES = new Set([
  "AT", "BE", "HR", "CY", "EE", "FI", "FR", "DE", "GR", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PT", "SK", "SI", "ES",
  "AD", "MC", "SM", "VA", "ME", "XK",
]);

// Arredondamento para cima das bordas: BRL de 500 em 500; EUR e USD de 100 em 100.
const STEP: Record<Currency, number> = { BRL: 500, EUR: 100, USD: 100 };
const up = (n: number, step: number) => Math.ceil(n / step) * step;
const thousands = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const mil = (n: number) => (n < 1000 ? String(n) : `${String(n / 1000).replace(".", ",")} mil`);

const DECLINE = { pt: "Prefiro ver na proposta", en: "I'd rather see it in the proposal" } as const;

// Rótulos: o parser (moneyIn) lê o menor número de cada faixa. Abaixo de mil, o valor sai sem "mil" e com o R$ repetido, para o intervalo não ser lido como "mil".
function labelsPt(borders: number[]): string[] {
  const r = (n: number) => `R$ ${mil(n)}`;
  const out = [`Menos de ${r(borders[0])}`];
  for (let i = 0; i + 1 < borders.length; i++) {
    const lo = borders[i];
    const hi = borders[i + 1];
    // "De R$ <a> a <b> mil": o "mil" vale para os dois. Com a faixa de baixo abaixo de mil, o R$ repete no fim.
    out.push(lo >= 1000 ? `De R$ ${String(lo / 1000).replace(".", ",")} a ${mil(hi)}` : `De R$ ${lo} a R$ ${mil(hi)}`);
  }
  out.push(`Acima de ${r(borders[borders.length - 1])}`);
  return out;
}

function labelsEn(borders: number[], currency: Currency): string[] {
  const sym = currency === "EUR" ? "€" : "US$";
  const e = (n: number) => `${sym}${thousands(n)}`;
  const out = [`Under ${e(borders[0])}`];
  for (let i = 0; i + 1 < borders.length; i++) out.push(`${e(borders[i])} to ${e(borders[i + 1])}`);
  out.push(`Over ${e(borders[borders.length - 1])}`);
  return out;
}

// Rótulos de uma moeda, prontos para os botões. Null sem base, sem fator da moeda ou com locale e moeda incompatíveis.
export function budgetBrackets(locale: Locale, currency: Currency): string[] | null {
  if ((locale === "pt") !== (currency === "BRL")) return null;
  const base = loadBase();
  const factor = currencyFactor(currency);
  if (!base || factor === null) return null;
  const step = STEP[currency];
  const mins = [base.min.landing, base.min.site, base.min.system].map((m) => up(m * factor, step));
  // O último limite é o dobro do maior mínimo, arredondado do mesmo jeito.
  const top = up(2 * Math.max(...mins), step);
  const borders = Array.from(new Set([...mins, top])).sort((a, b) => a - b);
  const labels = locale === "pt" ? labelsPt(borders) : labelsEn(borders, currency);
  return [...labels, DECLINE[locale]];
}

export type BudgetOptions = { cur: string; sets: Record<string, string[]> };

// Moeda do visitante. PT é sempre BRL. EN segue o país: zona do euro → EUR, senão USD. Sem cabeçalho do país (dev), usa a região do Accept-Language.
export function visitorCurrency(locale: Locale, country: string | null, acceptLanguage: string | null): Currency {
  if (locale === "pt") return "BRL";
  const code = country ? country.trim().toUpperCase() : regionOf(acceptLanguage);
  return code !== null && EURO_COUNTRIES.has(code) ? "EUR" : "USD";
}

function regionOf(acceptLanguage: string | null): string | null {
  for (const part of (acceptLanguage ?? "").split(",")) {
    const tag = part.split(";")[0].trim();
    const region = tag.split("-").slice(1).find((s) => /^[a-z]{2}$/i.test(s));
    if (region) return region.toUpperCase();
  }
  return null;
}

// Faixas que a tela mostra: PT só em BRL; EN em EUR e USD (quando a base tem fator). `chosen` é a moeda que o visitante escolheu (só vale em EN).
export function budgetFor(
  locale: Locale,
  country: string | null,
  acceptLanguage: string | null,
  chosen?: unknown,
): BudgetOptions | null {
  const sets: Record<string, string[]> = {};
  const currencies: Currency[] = locale === "pt" ? ["BRL"] : ["EUR", "USD"];
  for (const c of currencies) {
    const list = budgetBrackets(locale, c);
    if (list) sets[c] = list;
  }
  const keys = Object.keys(sets);
  if (!keys.length) return null;
  const pick = locale === "pt" ? "BRL" : chosen === "EUR" || chosen === "USD" ? chosen : visitorCurrency(locale, country, acceptLanguage);
  return { cur: keys.includes(pick) ? pick : keys[0], sets };
}

// Marcador lido pelo cliente: JSON codificado para não ter colchetes.
export function budgetMarker(b: BudgetOptions): string {
  return `[[faixas:${encodeURIComponent(JSON.stringify(b))}]]`;
}
