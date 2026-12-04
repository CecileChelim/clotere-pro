import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { SITE_URL_METIER, estHoteSitesNotaires, professionFromHost } from "@/lib/professions-config";
import { blogPath, getAllPosts } from "@/lib/blog";
import { CONFIGS, LANDINGS_MAJ } from "@/lib/landing-config";
import { createClient } from "@supabase/supabase-js";
import { entreesSitemapArticles, urlSite } from "@/lib/seo/articles";
import type { MetierSite } from "@/lib/professions-config";

// Hôtes Clotere : tout autre hôte est le domaine personnalisé d'un site.
const HOTES_CLOTERE = /(^|\.)clotere\.fr$|netlify\.app$|^localhost$|\.localhost$|comptelio|^\d+\.\d+\.\d+\.\d+$/;
type SiteSitemap = { id: string; slug: string; profession: MetierSite; domaine: string | null; domaine_statut: string | null; updated_at: string };

// sitemap.xml propre à chaque sous-domaine (avocat.clotere.fr / comptable.clotere.fr).
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const host = (await headers()).get("host");
  // Domaine personnalisé d'un site (www.etude-dupont.fr) : sitemap de ce seul site.
  const h = (host ?? "").split(":")[0];
  if (h && !HOTES_CLOTERE.test(h)) return sitemapDomainePerso(h.replace(/^www\./, ""));
  // site.clotere.fr : uniquement les sites des notaires (pas de landing ni de blog).
  if (estHoteSitesNotaires(host)) return sitemapSitesNotaires();
  const profession = professionFromHost(host);
  const { siteUrl, pages } = CONFIGS[profession];

  const landings: MetadataRoute.Sitemap = [
    { url: siteUrl, lastModified: LANDINGS_MAJ, changeFrequency: "weekly", priority: 1 },
    ...Object.values(pages).map((p) => ({ url: `${siteUrl}${p}`, lastModified: LANDINGS_MAJ, changeFrequency: "monthly" as const, priority: 0.9 })),
    { url: `${siteUrl}/blog`, lastModified: LANDINGS_MAJ, changeFrequency: "weekly", priority: 0.7 },
  ];
  const articles: MetadataRoute.Sitemap = getAllPosts(profession).map((p) => ({
    url: `${siteUrl}${blogPath(p.slug)}`,
    lastModified: p.updated ?? p.date,
    changeFrequency: "monthly",
    priority: 0.6,
  }));
  // Sites créés avec Clotere : seulement ceux dont l'abonnement est payé (pendant l'essai, ils sont en noindex).
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
  const { data: sites } = await db.from("sites").select("id, slug, profession, domaine, domaine_statut, updated_at, cabinets!inner(subscription_status, offre_site, page_seule, site_paye)")
    .eq("profession", profession).eq("cabinets.offre_site", true);
  type L = SiteSitemap & { cabinets: { subscription_status: string; page_seule: boolean; site_paye: boolean } | { subscription_status: string; page_seule: boolean; site_paye: boolean }[] };
  // Formule page : site payé à part (site_paye) ; sinon abonnement de base actif.
  const payes = ((sites ?? []) as L[]).filter((x) => { const c = Array.isArray(x.cabinets) ? x.cabinets[0] : x.cabinets; return c?.page_seule ? c.site_paye : c?.subscription_status === "actif"; });
  const sitesClients: MetadataRoute.Sitemap = payes.map((x) => ({
    url: `${siteUrl}/${x.slug}`, lastModified: x.updated_at, changeFrequency: "monthly", priority: 0.5,
  }));
  // Articles SEO des sites servis sur ce sous-domaine (ceux sur domaine personnalisé ont leur propre sitemap).
  const articlesClients = await entreesSitemapArticles(payes.filter((x) => x.domaine_statut !== "connecte"));
  return [...landings, ...articles, ...sitesClients, ...articlesClients];
}

/** sitemap.xml de site.clotere.fr : sites notaires dont l'abonnement est actif. */
async function sitemapSitesNotaires(): Promise<MetadataRoute.Sitemap> {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
  const { data } = await db.from("sites").select("id, slug, profession, domaine, domaine_statut, updated_at, cabinets!inner(subscription_status, offre_site)")
    .eq("profession", "notaire").eq("cabinets.offre_site", true).eq("cabinets.subscription_status", "actif");
  const sites = (data ?? []) as SiteSitemap[];
  const accueils = sites.map((x) => ({
    url: `${SITE_URL_METIER.notaire}/${x.slug}`, lastModified: x.updated_at, changeFrequency: "monthly" as const, priority: 0.5,
  }));
  return [...accueils, ...(await entreesSitemapArticles(sites.filter((x) => x.domaine_statut !== "connecte")))];
}

/** sitemap.xml d'un domaine personnalisé : accueil, mentions légales exclues, articles. */
async function sitemapDomainePerso(domaine: string): Promise<MetadataRoute.Sitemap> {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
  const { data } = await db.from("sites").select("id, slug, profession, domaine, domaine_statut, updated_at")
    .eq("domaine", domaine).eq("domaine_statut", "connecte").maybeSingle();
  if (!data) return [];
  const site = data as SiteSitemap;
  return [
    { url: urlSite(site), lastModified: site.updated_at, changeFrequency: "monthly", priority: 1 },
    ...(await entreesSitemapArticles([site])),
  ];
}
