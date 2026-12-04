import type { Metadata } from "next";
import ProposalChoose from "@/components/proposal/ProposalChoose";
import ProposalQuestion from "@/components/proposal/ProposalQuestion";
import ProposalSections from "@/components/proposal/ProposalSections";
import { getLocale } from "@/lib/locale";
import { longDate, validUntil, type ProposalDoc } from "@/lib/proposal-doc";
import { openToken } from "@/lib/proposal-token";
import { fill, proposalUi } from "@/lib/proposal-ui";

type Props = { params: { token: string } };

// Sem data de envio (issued vazio) a proposta ainda não saiu: trata como link inválido.
function openDoc(token: string): ProposalDoc | null {
  const doc = openToken<ProposalDoc>("client", token);
  return doc && doc.issued ? doc : null;
}

export function generateMetadata({ params }: Props): Metadata {
  const locale = openDoc(params.token)?.locale ?? getLocale();
  return {
    title: proposalUi[locale].metaTitle,
    robots: { index: false, follow: false },
  };
}

export default function ProposalPage({ params }: Props) {
  const doc = openDoc(params.token);

  if (!doc) {
    const ui = proposalUi[getLocale()];
    return (
      <div className="mx-auto max-w-3xl px-5 pb-24 pt-14 md:pt-24">
        <p className="label">[{ui.label}]</p>
        <h1 className="mt-4 font-display text-h1 font-extrabold uppercase">{ui.invalidTitle}</h1>
        <p className="mt-6 text-lg leading-relaxed text-muted">{ui.invalidText}</p>
      </div>
    );
  }

  const ui = proposalUi[doc.locale];
  const until = validUntil(doc) ?? new Date(doc.issued);
  const expired = until.getTime() < Date.now();
  const issued = new Date(doc.issued);

  return (
    <div className="mx-auto max-w-6xl px-5 pb-24 pt-14 md:pt-24">
      <p className="label">[{ui.label}]</p>
      <h1 className="mt-4 max-w-4xl font-display text-h1 font-extrabold uppercase">{doc.project}</h1>
      <p className="mt-6 text-lg leading-relaxed text-muted">
        {fill(ui.forLine, {
          name: doc.name,
          issued: longDate(issued, doc.locale),
          until: longDate(until, doc.locale),
        })}
      </p>
      {expired && (
        <p className="mt-6 max-w-2xl border-l-2 border-ink pl-4 leading-relaxed">
          {fill(ui.expired, { date: longDate(until, doc.locale) })}
        </p>
      )}

      <div className="mt-14 md:mt-20">
        <ProposalChoose doc={doc} token={params.token} expired={expired}>
          <ProposalSections doc={doc} />
        </ProposalChoose>
      </div>

      <div className="mt-16">
        <ProposalQuestion doc={doc} token={params.token} expired={expired} />
      </div>
    </div>
  );
}
