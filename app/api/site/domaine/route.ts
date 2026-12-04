import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { cabinetConnecte } from "@/lib/visibilite-serveur";
import { deconnecterDomaine, enregistrerDomaine, verifierDomaine } from "@/lib/site/domaine-actions";

/* Nom de domaine du site (onglet Publication de « Mon site »).
   POST   { domaine }  : enregistre le domaine (statut « attente »)
   GET               : vérifie le DNS ; à la 1re réussite, déclare le domaine sur Netlify et passe en « connecte »
   DELETE            : déconnecte le domaine */

async function contexte() {
  const ctx = await cabinetConnecte();
  if (!ctx || ctx.pro.role === "membre") return null;
  const db = createAdminClient();
  const { data: site } = await db.from("sites")
    .select("id, domaine, domaine_statut, domaine_connecte_at").eq("cabinet_id", ctx.cab.id).maybeSingle();
  return site ? { db, site } : null;
}

export async function POST(req: Request) {
  const c = await contexte();
  if (!c) return NextResponse.json({ ok: false }, { status: 401 });
  const { domaine } = (await req.json().catch(() => ({}))) as { domaine?: string };
  const r = await enregistrerDomaine(c.db, c.site, String(domaine ?? ""));
  return r.ok ? NextResponse.json(r) : NextResponse.json({ ok: false, error: r.error }, { status: r.status });
}

export async function GET() {
  const c = await contexte();
  if (!c) return NextResponse.json({ ok: false }, { status: 401 });
  return NextResponse.json(await verifierDomaine(c.db, c.site));
}

export async function DELETE() {
  const c = await contexte();
  if (!c) return NextResponse.json({ ok: false }, { status: 401 });
  return NextResponse.json(await deconnecterDomaine(c.db, c.site));
}
