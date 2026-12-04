import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { siteEnLigne } from "@/lib/abonnement";
import { chargerSitePublic } from "@/lib/site/serveur";
import { articlesDuSite, blogActifDuSite, dateFr, extrait, prefixeLiens, urlSite } from "@/lib/seo/articles";
import { CadreBlog } from "@/components/blog/CadreBlog";

/* Liste des articles d'un site créé avec Clotere : <site>/<slug>/blog (ou www.<domaine>/blog).
   Dossier statique : prioritaire sur la page de rdv /[ville]/[slug]. */

type Params = { params: Promise<{ ville: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { ville: slug } = await params;
  const s = await chargerSitePublic(slug);
  if (!s) return { title: "Page introuvable", robots: { index: false } };
  const titre = `Blog : articles et conseils | ${s.rendu.cabinet.nom}`;
  return {
    title: { absolute: titre },
    description: `Articles et conseils de ${s.rendu.cabinet.nom}${s.rendu.cabinet.ville ? `, ${s.rendu.cabinet.ville}` : ""}.`,
    alternates: { canonical: `${urlSite({ ...s.site })}/blog` },
  };
}

export default async function BlogPage({ params }: Params) {
  const { ville: slug } = await params;
  const s = await chargerSitePublic(slug);
  if (!s || !siteEnLigne(s.cab)) notFound();
  const [articles, blogActif] = await Promise.all([articlesDuSite(s.site.id), blogActifDuSite(s.site.id)]);
  // Avec l'accompagnement SEO, la page existe dès le départ (le menu y mène), même avant le premier article.
  if (!articles.length && !blogActif) notFound();
  const prefixe = prefixeLiens((await headers()).get("host"), s.site.slug);

  return (
    <CadreBlog d={s.rendu} accueil={prefixe || "/"}>
      <main className="mx-auto max-w-5xl px-6 py-14">
        <p className="text-sm font-medium uppercase tracking-[0.12em]" style={{ color: "var(--s-accent)" }}>Blog</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight">Nos articles et conseils</h1>
        {!articles.length && <p className="mt-6 text-black/60">Les premiers articles arrivent très bientôt.</p>}
        <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {articles.map((a) => (
            <a key={a.id} href={`${prefixe}/blog/${a.slug}`} className="group flex flex-col overflow-hidden rounded-2xl border border-black/10 bg-white transition hover:shadow-lg">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {a.image_url && <img src={a.image_url} alt="" className="h-44 w-full object-cover" />}
              <div className="flex flex-1 flex-col p-6">
                <p className="text-xs text-black/50">{dateFr(a.publie_le)}</p>
                <h2 className="mt-2 text-lg font-semibold leading-snug group-hover:underline">{a.titre}</h2>
                <p className="mt-3 text-sm leading-relaxed text-black/65">{a.meta_description || extrait(a.contenu)}</p>
                <span className="mt-auto pt-4 text-sm font-semibold" style={{ color: "var(--s-accent)" }}>Lire l&apos;article →</span>
              </div>
            </a>
          ))}
        </div>
      </main>
    </CadreBlog>
  );
}
