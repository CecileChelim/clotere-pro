import type { SiteRendu } from "@/lib/site/types";
import { variablesPalette } from "@/lib/site/palettes";
import { policesSite, FONT_INTER, FONT_MANROPE } from "@/components/mon-site/fonts";
import { BoutonRdv } from "@/components/mon-site/BoutonRdv";
import { Credit, MentionsLegales } from "@/components/mon-site/parts";

/* Cadre des pages d'articles (liste et article) d'un site créé avec Clotere :
   couleurs et police du site, en-tête avec retour au site et prise de rendez-vous. */
export function CadreBlog({ d, accueil, children }: { d: SiteRendu; accueil: string; children: React.ReactNode }) {
  return (
    <div className={`${policesSite} min-h-screen bg-[var(--s-fond)] text-[#111]`}
      style={{ ...variablesPalette(d.palette), fontFamily: d.template === "moderne" ? FONT_MANROPE : FONT_INTER }}>
      <header className="border-b border-black/10">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-5">
          <a href={accueil} className="text-lg font-semibold">{d.cabinet.nom}</a>
          <div className="flex items-center gap-5">
            <a href={accueil} className="hidden text-sm font-medium sm:inline" style={{ color: "var(--s-accent)" }}>← Retour au site</a>
            {d.lienRdv ? (
              <BoutonRdv lien={d.lienRdv} className="rounded-full px-4 py-2 text-sm font-semibold" style={{ background: "var(--s-accent)", color: "var(--s-sur-accent)" }}>
                Prendre rendez-vous
              </BoutonRdv>
            ) : d.cabinet.telephone ? (
              <a href={`tel:${d.cabinet.telephone.replace(/\s/g, "")}`} className="rounded-full px-4 py-2 text-sm font-semibold" style={{ background: "var(--s-accent)", color: "var(--s-sur-accent)" }}>
                {d.cabinet.telephone}
              </a>
            ) : null}
          </div>
        </div>
      </header>
      {children}
      <footer className="border-t border-black/10">
        <div className="mx-auto flex max-w-5xl flex-wrap justify-between gap-3 px-6 py-8 text-[13px] text-black/50">
          <p>{d.cabinet.nom}{d.cabinet.ville ? ` · ${d.cabinet.ville}` : ""}</p>
          <div className="flex gap-4"><MentionsLegales d={d} /><Credit d={d} /></div>
        </div>
      </footer>
    </div>
  );
}

/** Mise en forme du corps d'un article (HTML issu du Markdown). */
export const STYLE_ARTICLE =
  "text-[17px] leading-[1.75] text-black/80 [&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-[#111] " +
  "[&_h3]:mt-7 [&_h3]:mb-2 [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:text-[#111] [&_p]:my-4 [&_ul]:my-4 [&_ul]:list-disc [&_ul]:pl-6 " +
  "[&_ol]:my-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1 [&_strong]:text-[#111] [&_a]:underline [&_a]:underline-offset-2 [&_a]:text-[var(--s-accent)] " +
  "[&_blockquote]:my-6 [&_blockquote]:border-l-4 [&_blockquote]:border-[var(--s-accent)] [&_blockquote]:bg-[var(--s-fond2)] [&_blockquote]:px-5 [&_blockquote]:py-3 [&_blockquote_p]:my-0";
