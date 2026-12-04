import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { SITE_URL_METIER, type MetierSite } from "@/lib/professions-config";

/* Articles de l'accompagnement SEO publiés sur les sites créés avec Clotere.
   Lecture côté serveur uniquement (service_role) : la table contient les jetons de relecture. */

export type ArticlePublic = {
  id: string; titre: string; slug: string; meta_description: string | null; contenu: string;
  image_url: string | null; publie_le: string; updated_at: string;
};

type SiteRef = { id: string; slug: string; profession: MetierSite; domaine?: string | null; domaine_statut?: string | null };

/** Adresse publique du site : domaine personnalisé connecté, sinon <métier>.clotere.fr/<slug>. */
export function urlSite(site: SiteRef) {
  if (site.domaine && site.domaine_statut === "connecte") return `https://www.${site.domaine}`;
  return `${SITE_URL_METIER[site.profession]}/${site.slug}`;
}
export const urlArticle = (site: SiteRef, slugArticle: string) => `${urlSite(site)}/blog/${slugArticle}`;

/** Préfixe des liens internes selon l'hôte appelé : "" sur un domaine personnalisé, "/<slug>" sinon. */
export function prefixeLiens(host: string | null | undefined, slugSite: string) {
  const h = (host ?? "").split(":")[0];
  const clotere = /(^|\.)clotere\.fr$|netlify\.app$|^localhost$|\.localhost$|comptelio|^\d+\.\d+\.\d+\.\d+$/.test(h);
  return clotere ? `/${slugSite}` : "";
}

const COLS = "id, titre, slug, meta_description, contenu, image_url, publie_le, updated_at";

/** Propriétaires (cabinets / notaires) dont les articles sont publiés sur ce site Clotere (seo_reglages.cible = clotere). */
async function proprietairesDuSite(siteId: string) {
  const db = createAdminClient();
  const [{ data }, { data: site }] = await Promise.all([
    db.from("seo_reglages").select("cabinet_id, airtable_notaire_id").eq("site_id", siteId).eq("cible", "clotere"),
    db.from("sites").select("cabinet_id").eq("id", siteId).maybeSingle(),
  ]);
  const cabinets = new Set((data ?? []).map((r) => r.cabinet_id).filter(Boolean) as string[]);
  const notaires = (data ?? []).map((r) => r.airtable_notaire_id).filter(Boolean) as string[];
  // Par défaut, les articles d'un cabinet sont publiés sur son propre site Clotere (sauf réglage WordPress / à la main).
  if (site?.cabinet_id && !cabinets.has(site.cabinet_id)) {
    const { data: r } = await db.from("seo_reglages").select("cible").eq("cabinet_id", site.cabinet_id).maybeSingle();
    if (!r || r.cible === "clotere") cabinets.add(site.cabinet_id);
  }
  return { cabinets: [...cabinets], notaires };
}

/** Le site a l'accompagnement SEO (offre marketing) : cabinet avec l'offre Visibilité, ou notaire « marketing » rattaché au site. */
export async function blogActifDuSite(siteId: string): Promise<boolean> {
  const p = await proprietairesDuSite(siteId);
  if (p.notaires.length) return true;
  if (!p.cabinets.length) return false;
  const { data } = await createAdminClient().from("cabinets").select("id").in("id", p.cabinets).eq("offre_visibilite", true).limit(1);
  return !!data?.length;
}

/** Filtre « cabinet_id in (…) ou airtable_notaire_id in (…) » au format PostgREST. */
function filtreProprietaires(p: { cabinets: string[]; notaires: string[] }) {
  const parts = [
    ...(p.cabinets.length ? [`cabinet_id.in.(${p.cabinets.join(",")})`] : []),
    ...(p.notaires.length ? [`airtable_notaire_id.in.(${p.notaires.join(",")})`] : []),
  ];
  return parts.length ? parts.join(",") : null;
}

export async function articlesDuSite(siteId: string, limite = 50): Promise<ArticlePublic[]> {
  const filtre = filtreProprietaires(await proprietairesDuSite(siteId));
  if (!filtre) return [];
  const { data, error } = await createAdminClient().from("articles").select(COLS)
    .or(filtre).eq("statut", "publie").not("slug", "is", null).order("publie_le", { ascending: false }).limit(limite);
  if (error) { console.warn("[seo] articles :", error.message); return []; }
  return (data ?? []) as ArticlePublic[];
}

export async function articleDuSite(siteId: string, slug: string): Promise<ArticlePublic | null> {
  const filtre = filtreProprietaires(await proprietairesDuSite(siteId));
  if (!filtre) return null;
  const { data } = await createAdminClient().from("articles").select(COLS)
    .or(filtre).eq("statut", "publie").eq("slug", slug).limit(1).maybeSingle();
  return (data as ArticlePublic | null) ?? null;
}

export const dateFr = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

/** Premier paragraphe d'un article Markdown, sans mise en forme (extrait des listes). */
export function extrait(md: string, max = 180) {
  const p = md.replace(/\r/g, "").split(/\n\s*\n/).map((x) => x.trim()).find((x) => x && !x.startsWith("#")) ?? "";
  const t = p.replace(/[*_#>-]/g, "").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

/** Entrées de sitemap des articles publiés (liste /blog + chaque article) pour un ensemble de sites. */
export async function entreesSitemapArticles(sites: SiteRef[]) {
  const entrees: { url: string; lastModified: string; changeFrequency: "weekly" | "monthly"; priority: number }[] = [];
  if (!sites.length) return entrees;
  for (const site of sites) {
    const arts = await articlesDuSite(site.id, 500);
    if (!arts.length) continue;
    for (const a of arts) entrees.push({ url: urlArticle(site, a.slug), lastModified: a.updated_at, changeFrequency: "monthly", priority: 0.6 });
    entrees.push({ url: `${urlSite(site)}/blog`, lastModified: arts[0].updated_at, changeFrequency: "weekly", priority: 0.5 });
  }
  return entrees;
}
