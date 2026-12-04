import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { secretValide } from "@/lib/site/notaire";
import { deconnecterDomaine, enregistrerDomaine, verifierDomaine, CIBLES_DNS } from "@/lib/site/domaine-actions";
import { SITE_URL_METIER } from "@/lib/professions-config";
import { PALETTES } from "@/lib/site/palettes";
import { TEMPLATES } from "@/lib/site/types";

/* Page « Site internet » de l'espace notaire (via le serveur notaire, secret partagé).
   Body : { etudeId, action: "etat" | "domaine" | "verifier" | "deconnecter", domaine? }
   - etat        : le site existe-t-il ? adresse, modèle, couleurs, dernière modification, nom de domaine
   - domaine     : enregistre un nom de domaine (statut « attente »)
   - verifier    : vérifie le DNS et connecte le domaine
   - deconnecter : retire le nom de domaine */

export async function POST(req: Request) {
  if (!secretValide(req)) return NextResponse.json({ ok: false }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { etudeId?: string; action?: string; domaine?: string };
  if (!/^rec[A-Za-z0-9]{14}$/.test(body.etudeId ?? "")) return NextResponse.json({ ok: false, error: "Étude inconnue." }, { status: 400 });

  const db = createAdminClient();
  const { data: cab } = await db.from("cabinets").select("id, nom").eq("airtable_etude_id", body.etudeId).maybeSingle();
  const { data: site } = cab
    ? await db.from("sites").select("id, slug, template, palette, updated_at, domaine, domaine_statut, domaine_connecte_at").eq("cabinet_id", cab.id).maybeSingle()
    : { data: null };

  if (body.action === "etat" || !body.action) {
    if (!site) return NextResponse.json({ ok: true, existe: false });
    const apercu = process.env.SITE_NOTAIRE_BASE_URL || SITE_URL_METIER.notaire;
    return NextResponse.json({
      ok: true, existe: true, nom: cab?.nom ?? null,
      urlPublique: `${SITE_URL_METIER.notaire}/${site.slug}`,
      urlApercu: `${apercu}/${site.slug}`,
      modele: TEMPLATES.find((t) => t.id === site.template)?.nom ?? site.template,
      couleurs: PALETTES.find((p) => p.id === site.palette)?.nom ?? site.palette,
      modifieLe: site.updated_at,
      domaine: site.domaine, domaineStatut: site.domaine_statut, cibles: CIBLES_DNS,
    });
  }
  if (!site) return NextResponse.json({ ok: false, error: "Créez d'abord votre site avec « Modifier mon site »." }, { status: 404 });
  if (body.action === "domaine") {
    const r = await enregistrerDomaine(db, site, String(body.domaine ?? ""));
    return r.ok ? NextResponse.json(r) : NextResponse.json({ ok: false, error: r.error }, { status: r.status });
  }
  if (body.action === "verifier") return NextResponse.json(await verifierDomaine(db, site));
  if (body.action === "deconnecter") return NextResponse.json(await deconnecterDomaine(db, site));
  return NextResponse.json({ ok: false, error: "Action inconnue." }, { status: 400 });
}
