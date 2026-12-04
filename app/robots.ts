import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { SITE_URL_METIER, estHoteSitesNotaires, professionFromHost } from "@/lib/professions-config";
import { CONFIGS } from "@/lib/landing-config";

// robots.txt propre à chaque sous-domaine : pages publiques indexables, espace pro et pages à jeton exclus.
export default async function robots(): Promise<MetadataRoute.Robots> {
  const host = (await headers()).get("host");
  const h = (host ?? "").split(":")[0];
  const domainePerso = !!h && !/(^|\.)clotere\.fr$|netlify\.app$|^localhost$|\.localhost$|comptelio|^\d+\.\d+\.\d+\.\d+$/.test(h);
  const site = domainePerso ? `https://${h}` : estHoteSitesNotaires(host) ? SITE_URL_METIER.notaire : CONFIGS[professionFromHost(host)].siteUrl;
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/dashboard", "/login", "/signup", "/inscription", "/onboarding", "/auth/", "/reset-password", "/gestion/", "/suivi/"],
    },
    sitemap: `${site}/sitemap.xml`,
    host: site,
  };
}
