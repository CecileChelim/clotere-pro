import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { secretValide } from "@/lib/site/notaire";
import { urlRelecture } from "@/lib/seo/publication";
import { limiteRelecture } from "@/lib/visibilite";
import { extrait, urlSite } from "@/lib/seo/articles";

/* Page « Contenus SEO » de l'espace notaire (via le serveur notaire, secret partagé).
   Body : { notaireId } (id de la fiche Airtable info-notaire, comme dans l'admin SEO).
   Renvoie les articles de l'accompagnement SEO, sauf les brouillons de Clotere. */

type Ligne = {
  id: string; titre: string; statut: string; meta_description: string | null; contenu: string; image_url: string | null;
  relecture_jeton: string; pousse_le: string | null; valide_le: string | null; valide_par: string | null;
  publie_le: string | null; url_publication: string | null; commentaire_client: string | null;
};

export async function POST(req: Request) {
  if (!secretValide(req)) return NextResponse.json({ ok: false }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { notaireId?: string };
  const notaireId = body.notaireId ?? "";
  if (!/^rec[A-Za-z0-9]{14}$/.test(notaireId)) return NextResponse.json({ ok: false, error: "Notaire inconnu." }, { status: 400 });

  const db = createAdminClient();
  const [{ data: reglage }, { data, error }] = await Promise.all([
    db.from("seo_reglages").select("articles_par_mois, cible, site_id, site_url").eq("airtable_notaire_id", notaireId).maybeSingle(),
    db.from("articles")
      .select("id, titre, statut, meta_description, contenu, image_url, relecture_jeton, pousse_le, valide_le, valide_par, publie_le, url_publication, commentaire_client")
      .eq("airtable_notaire_id", notaireId).neq("statut", "brouillon")
      .order("pousse_le", { ascending: false, nullsFirst: false }).limit(200),
  ]);
  if (error) return NextResponse.json({ ok: false, error: "Contenus indisponibles pour le moment." }, { status: 500 });

  // Adresse du site où paraissent les articles : site Clotere (blog) ou site WordPress du client.
  let siteUrl: string | null = reglage?.cible === "wordpress" ? reglage.site_url : null;
  if (reglage?.cible === "clotere" && reglage.site_id) {
    const { data: site } = await db.from("sites").select("id, slug, domaine, domaine_statut").eq("id", reglage.site_id).maybeSingle();
    if (site) siteUrl = `${urlSite({ ...site, profession: "notaire" })}/blog`;
  }

  const articles = ((data ?? []) as Ligne[]).map((a) => ({
    id: a.id,
    titre: a.titre,
    // « erreur » de publication : côté client, l'article est simplement validé et en cours de mise en ligne.
    statut: a.statut === "erreur" ? "valide" : a.statut,
    resume: a.meta_description || extrait(a.contenu),
    image: a.image_url,
    envoyeLe: a.pousse_le,
    limite: a.pousse_le && a.statut === "a_relire" ? limiteRelecture(a.pousse_le).toISOString() : null,
    valideLe: a.valide_le,
    validePar: a.valide_par,
    publieLe: a.publie_le,
    url: a.statut === "publie" ? a.url_publication : null,
    urlRelecture: ["a_relire", "modifs_demandees"].includes(a.statut) ? urlRelecture(a.relecture_jeton) : null,
    commentaire: a.commentaire_client,
  }));

  return NextResponse.json({
    ok: true,
    articlesParMois: reglage?.articles_par_mois ?? null,
    siteUrl,
    articles,
  });
}
