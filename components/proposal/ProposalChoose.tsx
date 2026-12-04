"use client";

import { Fragment, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";
import {
  paymentChoices,
  validateAccept,
  type AcceptError,
  type PartyKind,
  type PaymentChoice,
} from "@/lib/proposal-accept";
import {
  money,
  optionLabel,
  planAmounts,
  pixPrice,
  proposalCopy,
  type DocOption,
  type DocOptionName,
  type ProposalDoc,
} from "@/lib/proposal-doc";
import { fill, proposalUi } from "@/lib/proposal-ui";

const field =
  "w-full rounded-xl border border-line bg-surface px-4 py-3.5 text-base text-ink placeholder:text-ink/35 transition-colors focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/10";
const SECTION = "grid gap-6 border-t border-line py-12 lg:grid-cols-12 lg:gap-10";
const HEAD = "font-display text-h2 font-extrabold uppercase";
const MONO_LABEL = "font-mono text-[11px] font-semibold uppercase tracking-widest";

// Ordem em que o primeiro campo com erro recebe o foco.
const FOCUS_ORDER = [
  "option",
  "legalName",
  "taxId",
  "address",
  "city",
  "state",
  "postalCode",
  "country",
  "signerName",
  "signerTaxId",
  "signerEmail",
  "payment",
  "agree",
];

type TextKey = "legalName" | "taxId" | "address" | "city" | "state" | "postalCode" | "country" | "signerName" | "signerTaxId" | "signerEmail";

type Form = Record<TextKey, string> & { website: string };

type Status = "idle" | "sending" | "sent" | "expired" | "failed";

function TextField({
  name,
  label,
  value,
  error,
  onChange,
  hint,
  inputMode,
  autoComplete,
  wide,
}: {
  name: TextKey;
  label: string;
  value: string;
  error?: string;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
  hint?: string;
  inputMode?: "numeric" | "text";
  autoComplete?: string;
  wide?: boolean;
}) {
  const id = `pa-${name}`;
  const errId = `${id}-error`;
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="font-mono text-[11px] font-semibold uppercase tracking-widest">
          {label}
        </label>
        {hint && <span className="text-xs text-muted">{hint}</span>}
      </div>
      <input
        id={id}
        name={name}
        value={value}
        onChange={onChange}
        inputMode={inputMode}
        autoComplete={autoComplete}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errId : undefined}
        className={`${field} mt-2`}
      />
      {error && (
        <p id={errId} className="mt-1.5 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

function ChoiceCard({
  id,
  name,
  checked,
  onChange,
  children,
}: {
  id: string;
  name: string;
  checked: boolean;
  onChange: () => void;
  children: ReactNode;
}) {
  return (
    <label className="relative block cursor-pointer">
      <input
        id={id}
        type="radio"
        name={name}
        checked={checked}
        onChange={onChange}
        className="peer sr-only"
      />
      <span className="flex h-full flex-col rounded-xl border border-line bg-surface p-4 transition-colors peer-checked:border-ink peer-checked:ring-2 peer-checked:ring-ink/15 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink">
        {children}
      </span>
    </label>
  );
}

export default function ProposalChoose({
  doc,
  token,
  expired,
  preview = false,
  children,
}: {
  doc: ProposalDoc;
  token: string;
  expired: boolean;
  preview?: boolean;
  children: ReactNode;
}) {
  const ui = proposalUi[doc.locale];
  const L = proposalCopy(doc.locale);
  const reduced = useReducedMotion();
  const brl = doc.currency === "BRL";
  const choices = paymentChoices(doc.currency).filter((c) => (c === "pix-full" || c === "card" ? doc.cash !== null : true));

  const [selected, setSelected] = useState<DocOptionName>(
    doc.options.find((o) => o.name === "Recomendado")?.name ?? doc.options[0].name,
  );
  const [kind, setKind] = useState<PartyKind>(brl ? "pj" : "foreign");
  const [form, setForm] = useState<Form>({
    legalName: "",
    taxId: "",
    address: "",
    city: "",
    state: "",
    postalCode: "",
    country: "",
    signerName: "",
    signerTaxId: "",
    signerEmail: doc.email,
    website: "",
  });
  const [payment, setPayment] = useState<PaymentChoice | "">(brl ? "" : "wise");
  const [agree, setAgree] = useState(false);
  const [noPortfolio, setNoPortfolio] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<string, AcceptError>>>({});
  const [status, setStatus] = useState<Status>("idle");
  const [sentTo, setSentTo] = useState("");

  const current = doc.options.find((o) => o.name === selected) ?? doc.options[0];
  const optName = (o: DocOption) => optionLabel(o.name, doc.locale, false);
  const entry = (o: DocOption) => planAmounts(o.price, o.plan)[0]?.amount ?? o.price;
  const pixTotal = payment === "pix-full" && doc.cash ? pixPrice(current.price, doc.cash.pixPct) : null;
  const total = pixTotal ?? current.price;
  const down = pixTotal ?? entry(current);

  function payText(c: PaymentChoice): string {
    if (c === "pix-plan") return fill(ui.payment.pixPlan, { entry: money(entry(current), doc.currency) });
    if (c === "pix-full" && doc.cash)
      return fill(ui.payment.pixFull, {
        pct: doc.cash.pixPct,
        total: money(pixPrice(current.price, doc.cash.pixPct), "BRL"),
      });
    if (c === "card" && doc.cash) return fill(ui.payment.card, { n: doc.cash.cardNoInterest });
    return fill(ui.payment.wise, { currency: doc.currency });
  }

  function choose(name: DocOptionName) {
    setSelected(name);
    document.getElementById("contrato")?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }

  function setText(k: TextKey) {
    return (e: ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      setForm((cur) => ({ ...cur, [k]: value }));
      setErrors((cur) => {
        if (!cur[k]) return cur;
        const next = { ...cur };
        delete next[k];
        return next;
      });
    };
  }

  const textProps = (k: TextKey) => ({ name: k, value: form[k], error: errText(k), onChange: setText(k) });

  function errText(k: string): string | undefined {
    const code = errors[k];
    return code ? ui.errors[code] : undefined;
  }

  function focusFirstError(keys: string[]) {
    const key = FOCUS_ORDER.find((k) => keys.includes(k));
    if (!key) return;
    const id =
      key === "option"
        ? `pa-option-${selected}`
        : key === "payment"
          ? `pa-payment-${payment || choices[0]}`
          : key === "agree"
            ? "pa-agree"
            : `pa-${key}`;
    document.getElementById(id)?.focus();
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status === "sending" || status === "sent" || expired) return;
    const checked = validateAccept({ ...form, kind, option: selected, payment, agree }, doc.currency);
    if (!checked.ok) {
      setErrors(checked.errors);
      focusFirstError(Object.keys(checked.errors));
      return;
    }
    setErrors({});
    setStatus("sending");
    try {
      const res = await fetch("/api/proposta/aceite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, website: form.website, ...checked.value, noPortfolio }),
      });
      if (res.ok) {
        setSentTo(checked.value.signerEmail);
        setStatus("sent");
        return;
      }
      if (res.status === 410) {
        setStatus("expired");
        return;
      }
      const data = (await res.json().catch(() => null)) as { errors?: Record<string, AcceptError> } | null;
      if (res.status === 422 && data?.errors && Object.keys(data.errors).length) {
        setErrors(data.errors);
        setStatus("idle");
        focusFirstError(Object.keys(data.errors));
        return;
      }
      setStatus("failed");
    } catch {
      setStatus("failed");
    }
  }

  const dark = (o: DocOption) => o.name === "Recomendado";
  const compare = doc.compare && doc.compare.length > 0 ? doc.compare : null;
  // Coluna do Recomendado na tabela: leve destaque de fundo.
  const colTint = (i: number) => (dark(doc.options[i]) ? "bg-charcoal/[0.04]" : "");

  function compareCell(v: string) {
    if (v === "✓")
      return (
        <span className="flex justify-center">
          <Check size={18} aria-hidden="true" className="text-ink" />
          <span className="sr-only">{ui.included}</span>
        </span>
      );
    if (v === "—")
      return (
        <>
          <span aria-hidden="true" className="text-muted">
            —
          </span>
          <span className="sr-only">{ui.notIncluded}</span>
        </>
      );
    return <span className="text-sm leading-relaxed">{v}</span>;
  }

  return (
    <>
      <section aria-labelledby="pa-options" className="border-t border-line py-12">
        <h2 id="pa-options" className={HEAD}>
          {L.h.options}
        </h2>

        <div className="mt-10 grid gap-5 lg:grid-cols-3">
          {doc.options.map((o) => {
            const on = selected === o.name;
            const isDark = dark(o);
            const muted = isDark ? "text-white/70" : "text-muted";
            return (
              <article
                key={o.name}
                className={`flex flex-col rounded-2xl border p-6 ${
                  isDark ? "border-charcoal bg-charcoal text-white shadow-dark" : "border-line bg-surface shadow-card"
                } ${on ? (isDark ? "ring-2 ring-lime" : "ring-2 ring-ink") : ""}`}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="font-display text-xl font-extrabold">{optName(o)}</h3>
                  {isDark && (
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-widest text-lime">
                      {ui.suggestedTag}
                    </span>
                  )}
                </div>
                <p className="mt-6 font-display text-3xl font-extrabold">{money(o.price, doc.currency)}</p>
                {o.deadline && <p className={`mt-3 text-sm ${muted}`}>{`${L.estimated}: ${o.deadline}`}</p>}
                <p className={`mt-5 flex-1 text-sm leading-relaxed ${muted}`}>{o.summary ?? (doc.v === 2 ? "" : o.scope)}</p>
                {o.plan.length > 0 && (
                  <p className={`mt-5 text-sm ${muted}`}>{fill(ui.entry, { amount: money(entry(o), doc.currency) })}</p>
                )}
                <div className="mt-6">
                  <button
                    type="button"
                    onClick={() => choose(o.name)}
                    aria-pressed={on}
                    disabled={expired || preview}
                    className={`${isDark ? "btn-brut btn-brut--dark" : "btn-brut"} w-full text-center disabled:translate-y-0 disabled:opacity-50`}
                  >
                    {on ? ui.chosen : fill(ui.choose, { option: optName(o) })}
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        {compare && (
          <div className="mt-14">
            <p aria-hidden="true" className={MONO_LABEL}>
              {ui.compareTitle}
            </p>
            <table className="mt-4 hidden w-full table-fixed border-collapse text-left sm:table">
              <caption className="sr-only">{ui.compareTitle}</caption>
              <colgroup>
                <col className="w-[34%]" />
                {doc.options.map((o) => (
                  <col key={o.name} />
                ))}
              </colgroup>
              <thead>
                <tr>
                  <th scope="col" />
                  {doc.options.map((o, i) => (
                    <th
                      key={o.name}
                      scope="col"
                      className={`${colTint(i)} break-words px-2 py-4 text-center align-bottom font-display text-base font-extrabold`}
                    >
                      {optName(o)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {compare.map((row) => (
                  <tr key={row.label} className="border-t border-line">
                    <th scope="row" className="py-4 pr-3 text-left text-sm font-semibold">
                      {row.label}
                    </th>
                    {doc.options.map((o, i) => (
                      <td key={o.name} className={`${colTint(i)} px-2 py-4 text-center align-middle`}>
                        {compareCell(row.values[i] ?? "")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Mobile: o label ocupa a linha toda e os 3 valores ficam em colunas iguais embaixo. */}
            <table className="mt-4 w-full table-fixed border-collapse text-left sm:hidden">
              <caption className="sr-only">{ui.compareTitle}</caption>
              <thead>
                <tr>
                  {doc.options.map((o, i) => (
                    <th
                      key={o.name}
                      scope="col"
                      className={`${colTint(i)} break-words px-1 py-3 text-center align-bottom text-xs font-semibold`}
                    >
                      {optName(o)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {compare.map((row) => (
                  <Fragment key={row.label}>
                    <tr className="border-t border-line">
                      <th scope="row" colSpan={doc.options.length} className="pb-1 pt-4 text-left text-sm font-semibold">
                        {row.label}
                      </th>
                    </tr>
                    <tr>
                      {doc.options.map((o, i) => (
                        <td key={o.name} className={`${colTint(i)} px-1 pb-4 text-center align-middle`}>
                          {compareCell(row.values[i] ?? "")}
                        </td>
                      ))}
                    </tr>
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!compare && doc.differences && <p className="mt-8 max-w-prose leading-relaxed text-muted">{doc.differences}</p>}
        {doc.urgencyPct ? <p className="mt-6 max-w-prose text-sm leading-relaxed text-muted">{L.urgency(doc.urgencyPct)}</p> : null}
      </section>

      {children}

      {!preview && (
        <section id="contrato" aria-labelledby="pa-contract" className={`${SECTION} scroll-mt-24`}>
          <div className="lg:col-span-4">
            <h2 id="pa-contract" className="font-display text-h2 font-extrabold uppercase">
              {ui.contractTitle}
            </h2>
          </div>
          <div className="lg:col-span-8">
            {expired ? (
              <p role="alert" className="max-w-prose border-l-2 border-ink pl-4 leading-relaxed">
                {ui.errors.expiredSubmit}
              </p>
            ) : status === "sent" ? (
              <div role="status" className="rounded-3xl bg-charcoal p-8 text-white shadow-dark sm:p-12">
                <p className="font-display text-xl text-lime" aria-hidden="true">
                  ✦
                </p>
                <h3 className="mt-4 font-display text-h2 font-extrabold uppercase">{ui.successTitle}</h3>
                <p className="mt-5 max-w-xl leading-relaxed text-white/70">{fill(ui.successText, { email: sentTo })}</p>
              </div>
            ) : (
              <form onSubmit={onSubmit} noValidate className="relative">
                <p className="max-w-prose leading-relaxed text-muted">{ui.contractText}</p>

                <fieldset className="mt-8">
                  <legend className="font-mono text-[11px] font-semibold uppercase tracking-widest">{ui.optionField}</legend>
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    {doc.options.map((o) => (
                      <ChoiceCard
                        key={o.name}
                        id={`pa-option-${o.name}`}
                        name="option"
                        checked={selected === o.name}
                        onChange={() => setSelected(o.name)}
                      >
                        <span className="font-display text-base font-extrabold">{optName(o)}</span>
                        <span className="mt-1 text-sm text-muted">{money(o.price, doc.currency)}</span>
                      </ChoiceCard>
                    ))}
                  </div>
                  {errText("option") && (
                    <p role="alert" className="mt-2 text-sm text-red-700">
                      {errText("option")}
                    </p>
                  )}
                </fieldset>

                {brl && (
                  <fieldset className="mt-8">
                    <legend className="font-mono text-[11px] font-semibold uppercase tracking-widest">{ui.kindField}</legend>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      {(["pj", "pf"] as const).map((k) => (
                        <ChoiceCard
                          key={k}
                          id={`pa-kind-${k}`}
                          name="kind"
                          checked={kind === k}
                          onChange={() => {
                            setKind(k);
                            setErrors({});
                          }}
                        >
                          <span className="font-display text-base font-extrabold">
                            {k === "pj" ? ui.kindPj : ui.kindPf}
                          </span>
                        </ChoiceCard>
                      ))}
                    </div>
                  </fieldset>
                )}

                <div className="mt-8 grid gap-5 sm:grid-cols-2">
                  {kind === "pj" && (
                    <>
                      <TextField {...textProps("legalName")} label={ui.fields.legalNamePj} wide />
                      <TextField {...textProps("taxId")} label={ui.fields.taxIdPj} />
                    </>
                  )}
                  {kind === "pf" && (
                    <>
                      <TextField {...textProps("legalName")} label={ui.fields.legalNamePf} wide />
                      <TextField {...textProps("taxId")} label={ui.fields.taxIdPf} inputMode="numeric" />
                    </>
                  )}
                  {kind === "foreign" && (
                    <>
                      <TextField {...textProps("legalName")} label={ui.fields.legalNameForeign} wide />
                      <TextField
                        {...textProps("taxId")}
                        label={ui.fields.taxIdForeign}
                        hint={ui.optional}
                      />
                    </>
                  )}

                  <TextField {...textProps("address")} label={ui.fields.address} wide autoComplete="street-address" />
                  <TextField {...textProps("city")} label={ui.fields.city} autoComplete="address-level2" />
                  {kind === "foreign" ? (
                    <TextField {...textProps("state")} label={ui.fields.stateForeign} hint={ui.optional} />
                  ) : (
                    <TextField {...textProps("state")} label={ui.fields.state} />
                  )}
                  <TextField
                    {...textProps("postalCode")}
                    label={ui.fields.postalCode}
                    inputMode={brl ? "numeric" : "text"}
                    autoComplete="postal-code"
                  />
                  {kind === "foreign" && <TextField {...textProps("country")} label={ui.fields.country} autoComplete="country-name" />}

                  {kind !== "pf" && (
                    <TextField
                      {...textProps("signerName")}
                      label={ui.fields.signerName}
                      autoComplete="name"
                    />
                  )}
                  {kind === "pj" && (
                    <TextField {...textProps("signerTaxId")} label={ui.fields.signerTaxId} inputMode="numeric" />
                  )}
                  <TextField
                    {...textProps("signerEmail")}
                    label={ui.fields.signerEmail}
                    autoComplete="email"
                    wide
                  />
                </div>

                <fieldset className="mt-10">
                  <legend className="font-mono text-[11px] font-semibold uppercase tracking-widest">{ui.payment.title}</legend>
                  {brl ? (
                    <div className="mt-3 grid gap-3 sm:grid-cols-3">
                      {choices.map((c) => (
                        <ChoiceCard
                          key={c}
                          id={`pa-payment-${c}`}
                          name="payment"
                          checked={payment === c}
                          onChange={() => setPayment(c)}
                        >
                          <span className="text-sm leading-relaxed">{payText(c)}</span>
                        </ChoiceCard>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-3 leading-relaxed">{payText("wise")}</p>
                  )}
                  {errText("payment") && (
                    <p role="alert" className="mt-2 text-sm text-red-700">
                      {errText("payment")}
                    </p>
                  )}
                </fieldset>

                <p className="mt-8 border-l-2 border-ink pl-4 leading-relaxed">
                  {fill(ui.summary, {
                    option: optName(current),
                    total: money(total, doc.currency),
                    entry: money(down, doc.currency),
                  })}
                </p>
                {noPortfolio && <p className="mt-3 text-sm leading-relaxed text-muted">{ui.noPortfolioSummary}</p>}

                <div className="mt-8">
                  <label htmlFor="pa-no-portfolio" className="flex cursor-pointer items-start gap-3">
                    <input
                      id="pa-no-portfolio"
                      name="noPortfolio"
                      type="checkbox"
                      checked={noPortfolio}
                      onChange={(e) => setNoPortfolio(e.target.checked)}
                      className="mt-1 h-4 w-4 shrink-0 accent-ink"
                    />
                    <span>
                      <span className="block leading-relaxed">{ui.noPortfolio}</span>
                      <span className="mt-1 block text-sm leading-relaxed text-muted">{ui.noPortfolioHelp}</span>
                    </span>
                  </label>
                </div>

                <div className="mt-8">
                  <label htmlFor="pa-agree" className="flex cursor-pointer items-start gap-3">
                    <input
                      id="pa-agree"
                      name="agree"
                      type="checkbox"
                      checked={agree}
                      onChange={(e) => {
                        setAgree(e.target.checked);
                        setErrors((cur) => {
                          const next = { ...cur };
                          delete next.agree;
                          return next;
                        });
                      }}
                      aria-invalid={errText("agree") ? true : undefined}
                      aria-describedby={errText("agree") ? "pa-agree-error" : undefined}
                      className="mt-1 h-4 w-4 shrink-0 accent-ink"
                    />
                    <span className="leading-relaxed">{ui.agree}</span>
                  </label>
                  {errText("agree") && (
                    <p id="pa-agree-error" className="mt-1.5 text-sm text-red-700">
                      {errText("agree")}
                    </p>
                  )}
                </div>

                <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                  <label>
                    Website
                    <input
                      name="website"
                      value={form.website}
                      onChange={(e) => setForm((cur) => ({ ...cur, website: e.target.value }))}
                      tabIndex={-1}
                      autoComplete="off"
                    />
                  </label>
                </div>

                <div className="mt-10 flex flex-wrap items-center gap-4">
                  <button
                    type="submit"
                    disabled={status === "sending" || status === "expired"}
                    className="btn-brut px-9 py-4 text-lg disabled:translate-y-0 disabled:opacity-60"
                  >
                    {status === "sending" ? ui.sending : ui.submit}
                  </button>
                </div>
                <p className="mt-5 max-w-xl text-xs leading-relaxed text-muted">{ui.privacy}</p>
                {status === "failed" && (
                  <p role="alert" className="mt-4 max-w-xl text-sm text-red-700">
                    {ui.errors.generic}
                  </p>
                )}
                {status === "expired" && (
                  <p role="alert" className="mt-4 max-w-xl text-sm text-red-700">
                    {ui.errors.expiredSubmit}
                  </p>
                )}
              </form>
            )}
          </div>
        </section>
      )}
    </>
  );
}
