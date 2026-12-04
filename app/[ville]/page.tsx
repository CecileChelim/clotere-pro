import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { after } from "next/server";
import { siteEnLigne } from "@/lib/abonnement";
import { synchroniserGoogle } from "@/lib/google";
import { SITE_URL_METIER, metierSiteFromHost } from "@/lib/professions-config";
import { chargerSitePublic } from "@/lib/site/serveur";
import { SiteRenderer } from "@/components/mon-site/SiteRenderer";
import { articlesDuSite, blogActifDuSite, dateFr, extrait, prefixeLiens } from "@/lib/seo/articles";

/* Site internet créé avec Clotere : avocat.clotere.fr/<slug>, comptable.clotere.fr/<slug> ou site.clotere.fr/<slug> (notaires).
   Le segment s'appelle [ville] pour partager le niveau avec la page de rdv /[ville]/[slug] (Next impose un seul nom). */

type Params = { params: Promise<{ ville: string }> };

/** Ancienneté (ms) de la dernière synchronisation Google. */
const depuis = (iso: string | null | undefined) => (iso ? Date.now() - new Date(iso).getTime() : Infinity);

const SITES = SITE_URL_METIER;

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { ville: slug } = await params;
  const s = await chargerSitePublic(slug);
  if (!s) return { title: "Page introuvable", robots: { index: false } };
  const c = s.rendu.contenu;
  const titre = `${c.hero.surtitre} | ${s.rendu.cabinet.nom}`;
  // Indexé seulement une fois l'abonnement payé (pendant l'essai : en ligne mais noindex).
  const indexable = s.cab?.page_seule ? !!s.cab?.site_paye : s.cab?.subscription_status === "actif";
  return {
    title: { absolute: titre },
    description: c.hero.accroche,
    alternates: { canonical: `${SITES[s.rendu.profession]}/${s.site.slug}` },
    robots: indexable ? { index: true, follow: true } : { index: false, follow: false },
    openGraph: { type: "website", locale: "fr_FR", siteName: s.rendu.cabinet.nom, title: titre, description: c.hero.accroche, url: `${SITES[s.rendu.profession]}/${s.site.slug}`, images: s.site.photo_couverture ? [{ url: s.site.photo_couverture }] : undefined },
    twitter: { card: "summary", title: titre, description: c.hero.accroche },
  };
}

export default async function SitePage({ params }: Params) {
  const { ville: slug } = await params;
  const s = await chargerSitePublic(slug);
  if (!s) notFound();

  // Un site n'est servi que sur le sous-domaine de son métier (avocat., comptable., site. pour les notaires), en production.
  const host = (await headers()).get("host") ?? "";
  if (host.endsWith("clotere.fr") && metierSiteFromHost(host) !== s.rendu.profession) redirect(`${SITES[s.rendu.profession]}/${s.site.slug}`);

  if (!siteEnLigne(s.cab)) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-white px-6 text-center">
        <div>
          <p className="text-2xl font-medium text-gray-950">{s.rendu.cabinet.nom}</p>
          <p className="mt-3 text-gray-600">Ce site est momentanément indisponible.</p>
          {s.rendu.cabinet.telephone && <p className="mt-6 text-gray-950">{s.rendu.cabinet.telephone}</p>}
        </div>
      </main>
    );
  }

  // Note et avis Google rafraîchis en arrière-plan au plus une fois par semaine.
  const cab = s.cab;
  const ilYa = depuis(cab?.google_synced_at);
  if (cab?.id && cab.google_business_url && ilYa > 7 * 24 * 3600e3) {
    after(() => synchroniserGoogle(cab.id).then((r) => { if (!r.ok) console.warn("[google]", r.raison); }));
  }

  // Articles de l'accompagnement SEO : les 3 derniers sur la page d'accueil, lien vers la liste.
  // Client site + SEO : entrée « Blog » dans le menu (page liste) et section blog sur l'accueil dès le premier article.
  const [articles, blogActif] = await Promise.all([articlesDuSite(s.site.id, 3), blogActifDuSite(s.site.id)]);
  const prefixe = prefixeLiens(host, s.site.slug);
  const d = articles.length || blogActif ? {
    ...s.rendu,
    articles: articles.map((x) => ({ titre: x.titre, date: dateFr(x.publie_le), texte: x.meta_description || extrait(x.contenu), url: `${prefixe}/blog/${x.slug}` })),
    lienBlog: `${prefixe}/blog`,
    blogActif: blogActif || articles.length > 0,
  } : s.rendu;

  return <SiteRenderer d={d} />;
}
