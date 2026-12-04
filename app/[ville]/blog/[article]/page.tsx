import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { siteEnLigne } from "@/lib/abonnement";
import { chargerSitePublic } from "@/lib/site/serveur";
import { markdownVersHtml } from "@/lib/markdown";
import { articleDuSite, articlesDuSite, dateFr, extrait, prefixeLiens, urlArticle, urlSite } from "@/lib/seo/articles";
import { CadreBlog, STYLE_ARTICLE } from "@/components/blog/CadreBlog";
import { BoutonRdv } from "@/components/mon-site/BoutonRdv";

/* Article publié sur un site créé avec Clotere : <site>/<slug>/blog/<article> (ou www.<domaine>/blog/<article>). */

type Params = { params: Promise<{ ville: string; article: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { ville: slug, article } = await params;
  const s = await chargerSitePublic(slug);
  const a = s ? await articleDuSite(s.site.id, article) : null;
  if (!s || !a) return { title: "Page introuvable", robots: { index: false } };
  const description = a.meta_description || extrait(a.contenu, 155);
  const url = urlArticle(s.site, a.slug);
  return {
    title: { absolute: `${a.titre} | ${s.rendu.cabinet.nom}` },
    description,
    alternates: { canonical: url },
    openGraph: { type: "article", locale: "fr_FR", siteName: s.rendu.cabinet.nom, title: a.titre, description, url, publishedTime: a.publie_le, ...(a.image_url ? { images: [a.image_url] } : {}) },
  };
}

export default async function ArticlePage({ params }: Params) {
  const { ville: slug, article } = await params;
  const s = await chargerSitePublic(slug);
  if (!s || !siteEnLigne(s.cab)) notFound();
  const a = await articleDuSite(s.site.id, article);
  if (!a) notFound();
  const prefixe = prefixeLiens((await headers()).get("host"), s.site.slug);
  const autres = (await articlesDuSite(s.site.id, 4)).filter((x) => x.id !== a.id).slice(0, 3);
  const d = s.rendu;

  // Données structurées (Article) pour Google.
  const jsonLd = {
    "@context": "https://schema.org", "@type": "Article", headline: a.titre, description: a.meta_description || extrait(a.contenu, 155),
    datePublished: a.publie_le, dateModified: a.updated_at, mainEntityOfPage: urlArticle(s.site, a.slug),
    ...(a.image_url ? { image: [a.image_url] } : {}),
    author: { "@type": "Organization", name: d.cabinet.nom, url: urlSite(s.site) },
    publisher: { "@type": "Organization", name: d.cabinet.nom },
  };

  return (
    <CadreBlog d={d} accueil={prefixe || "/"}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <main className="mx-auto max-w-3xl px-6 py-14">
        <a href={`${prefixe}/blog`} className="text-sm font-medium" style={{ color: "var(--s-accent)" }}>← Tous les articles</a>
        <h1 className="mt-5 text-4xl font-semibold leading-tight tracking-tight">{a.titre}</h1>
        <p className="mt-4 text-sm text-black/50">Publié le {dateFr(a.publie_le)} · {d.cabinet.nom}</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {a.image_url && <img src={a.image_url} alt="" className="mt-8 w-full rounded-2xl object-cover" />}
        <article className={`mt-8 ${STYLE_ARTICLE}`} dangerouslySetInnerHTML={{ __html: markdownVersHtml(a.contenu) }} />

        <aside className="mt-14 rounded-2xl p-8" style={{ background: "var(--s-fond2)" }}>
          <p className="text-xl font-semibold">Une question sur votre situation ?</p>
          <p className="mt-2 text-[15px] text-black/70">{d.cabinet.nom}{d.cabinet.ville ? ` vous accompagne à ${d.cabinet.ville}` : " vous accompagne"}, à l&apos;étude ou à distance.</p>
          <div className="mt-5">
            {d.lienRdv ? (
              <BoutonRdv lien={d.lienRdv} className="rounded-full px-5 py-2.5 text-sm font-semibold" style={{ background: "var(--s-accent)", color: "var(--s-sur-accent)" }}>Prendre rendez-vous</BoutonRdv>
            ) : (
              <a href={`${prefixe || "/"}#contact`} className="inline-block rounded-full px-5 py-2.5 text-sm font-semibold" style={{ background: "var(--s-accent)", color: "var(--s-sur-accent)" }}>Nous contacter</a>
            )}
          </div>
        </aside>

        {autres.length > 0 && (
          <section className="mt-14">
            <p className="text-lg font-semibold">À lire aussi</p>
            <ul className="mt-4 space-y-3">
              {autres.map((x) => (
                <li key={x.id}><a href={`${prefixe}/blog/${x.slug}`} className="text-[15px] font-medium underline underline-offset-2">{x.titre}</a></li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </CadreBlog>
  );
}
