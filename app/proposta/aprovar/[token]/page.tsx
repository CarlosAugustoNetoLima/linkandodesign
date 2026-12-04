import type { Metadata } from "next";
import ApprovePanel from "@/components/proposal/ApprovePanel";
import ProposalChoose from "@/components/proposal/ProposalChoose";
import ProposalSections from "@/components/proposal/ProposalSections";
import type { ProposalDoc } from "@/lib/proposal-doc";
import { openToken, type ApprovePayload } from "@/lib/proposal-token";

export const metadata: Metadata = {
  title: "Aprovar proposta · Linkando Design",
  robots: { index: false, follow: false },
};

export default function ApprovePage({ params }: { params: { token: string } }) {
  const payload = openToken<ApprovePayload>("approve", params.token);

  if (!payload) {
    return (
      <div className="mx-auto max-w-3xl px-5 pb-24 pt-14 md:pt-24">
        <p className="label">[Aprovação]</p>
        <h1 className="mt-4 font-display text-h1 font-extrabold uppercase">Aprovar proposta</h1>
        <p className="mt-6 text-lg leading-relaxed text-muted">Link de aprovação inválido ou vencido (vale 30 dias).</p>
      </div>
    );
  }

  const doc: ProposalDoc = payload.doc;

  return (
    <div className="mx-auto max-w-6xl px-5 pb-24 pt-14 md:pt-24">
      <p className="label">[Aprovação]</p>
      <h1 className="mt-4 font-display text-h1 font-extrabold uppercase">Aprovar proposta</h1>
      <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted">
        Só você vê esta página. Nada vai ao cliente antes do clique em Enviar.
      </p>

      <div className="mt-14">
        <ApprovePanel token={params.token} doc={doc} internal={payload.internal} />
      </div>

      <section className="mt-20 border-t border-line pt-12">
        <h2 className="font-display text-h2 font-extrabold uppercase">Prévia (valores originais)</h2>
        <div className="mt-10">
          <ProposalChoose doc={doc} token={params.token} expired={false} preview>
            <ProposalSections doc={doc} />
          </ProposalChoose>
        </div>
      </section>
    </div>
  );
}
