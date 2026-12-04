import {
  money,
  optionLabel,
  paymentLines,
  planAmounts,
  pixPrice,
  proposalCopy,
  type ProposalDoc,
} from "@/lib/proposal-doc";
import { fill, proposalUi } from "@/lib/proposal-ui";

const SECTION = "grid gap-6 border-t border-line py-12 lg:grid-cols-12 lg:gap-10";
const HEAD = "font-display text-h2 font-extrabold uppercase lg:col-span-4";
const BODY = "lg:col-span-8";
const TINT = "bg-charcoal/[0.04]";

function Bullets({ items }: { items: string[] }) {
  return (
    <ul className="max-w-prose space-y-3">
      {items.map((item) => (
        <li key={item} className="flex gap-4 leading-relaxed">
          <span aria-hidden="true" className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-ink" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

// Tabela só quando todas as opções têm as mesmas parcelas (mesmo %, mesmo rótulo), senão cai nos bullets.
function samePlan(doc: ProposalDoc): boolean {
  const [first, ...rest] = doc.options;
  return rest.every(
    (o) =>
      o.plan.length === first.plan.length &&
      o.plan.every((p, i) => p.pct === first.plan[i].pct && p.label === first.plan[i].label),
  );
}

function PaymentTable({ doc }: { doc: ProposalDoc }) {
  const L = proposalCopy(doc.locale);
  const T = proposalUi[doc.locale].paymentTable;
  const cash = doc.cash;
  const plan = doc.options[0].plan;
  const headers = [
    ...plan.map((p) => `${p.pct}% ${p.label}`),
    ...(cash ? [fill(T.pix, { pct: cash.pixPct })] : []),
  ];
  const rows = doc.options.map((o) => ({
    o,
    name: optionLabel(o.name, doc.locale, false),
    tint: o.name === "Recomendado" ? TINT : "",
    total: money(o.price, doc.currency),
    parts: planAmounts(o.price, o.plan).map((p) => money(p.amount, doc.currency)),
    pix: cash ? money(pixPrice(o.price, cash.pixPct), "BRL") : null,
  }));
  const notes = cash
    ? [L.entry, L.card(cash.cardNoInterest, cash.cardWithInterest), L.methods]
    : [L.entry, L.foreign];

  return (
    <>
      <table className="hidden w-full table-fixed border-collapse text-left sm:table">
        <caption className="sr-only">{L.h.payment}</caption>
        <colgroup>
          <col className="w-[22%]" />
          <col className="w-[16%]" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col" className="pb-4 align-bottom text-sm font-semibold">
              {T.option}
            </th>
            <th scope="col" className="pb-4 text-right align-bottom text-sm font-semibold">
              {T.total}
            </th>
            {headers.map((h, i) => (
              <th key={i} scope="col" className="pb-4 pl-3 text-right align-bottom text-sm font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.o.name} className={`border-t border-line ${r.tint}`}>
              <th scope="row" className="py-4 pr-3 text-left font-display text-base font-extrabold">
                {r.name}
              </th>
              <td className="py-4 text-right">{r.total}</td>
              {r.parts.map((v, i) => (
                <td key={i} className="py-4 pl-3 text-right">
                  {v}
                </td>
              ))}
              {r.pix && <td className="py-4 pl-3 text-right">{r.pix}</td>}
            </tr>
          ))}
        </tbody>
      </table>

      {/* Mobile: nome da opção numa linha e os valores em grid de 2 colunas, rótulo pequeno acima de cada valor. */}
      <div className="sm:hidden">
        {rows.map((r) => (
          <div key={r.o.name} className={`border-t border-line px-3 py-4 ${r.tint}`}>
            <p className="font-display text-base font-extrabold">{r.name}</p>
            <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3">
              <div>
                <dt className="text-xs text-muted">{T.total}</dt>
                <dd className="font-semibold">{r.total}</dd>
              </div>
              {r.parts.map((v, i) => (
                <div key={i}>
                  <dt className="text-xs text-muted">{headers[i]}</dt>
                  <dd className="font-semibold">{v}</dd>
                </div>
              ))}
              {r.pix && (
                <div>
                  <dt className="text-xs text-muted">{headers[headers.length - 1]}</dt>
                  <dd className="font-semibold">{r.pix}</dd>
                </div>
              )}
            </dl>
          </div>
        ))}
      </div>

      <div className="mt-6">
        <Bullets items={notes} />
      </div>
    </>
  );
}

export default function ProposalSections({ doc }: { doc: ProposalDoc }) {
  const L = proposalCopy(doc.locale);

  return (
    <div>
      <section className={SECTION}>
        <h2 className={HEAD}>{L.h.understanding}</h2>
        <p className={`${BODY} max-w-prose text-lg leading-relaxed`}>{doc.understanding}</p>
      </section>

      <section className={SECTION}>
        <h2 className={HEAD}>{L.h.scope}</h2>
        <ol className={`${BODY} max-w-prose divide-y divide-line`}>
          {doc.scope.map((line, i) => (
            <li key={line} className="flex gap-5 py-4 leading-relaxed">
              <span className="w-8 shrink-0 font-mono text-xs font-semibold text-muted">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span>{line}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className={SECTION}>
        <h2 className={HEAD}>{L.h.deadline}</h2>
        <div className={`${BODY} max-w-prose`}>
          {doc.deadline && <p className="text-lg leading-relaxed">{doc.deadline}</p>}
          <p className="mt-3 text-sm leading-relaxed text-muted">{L.deadlineNote}</p>
        </div>
      </section>

      <section className={SECTION}>
        <h2 className={HEAD}>{L.h.payment}</h2>
        <div className={BODY}>
          {samePlan(doc) ? <PaymentTable doc={doc} /> : <Bullets items={paymentLines(doc)} />}
        </div>
      </section>

      <section className={SECTION}>
        <h2 className={HEAD}>{L.h.contract}</h2>
        <div className={BODY}>
          <Bullets items={doc.contract} />
        </div>
      </section>
    </div>
  );
}
