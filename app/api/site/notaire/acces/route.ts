import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { SITE_URL_METIER } from "@/lib/professions-config";
import { ConflitCompte, notaireValide, preparerAccesNotaire } from "@/lib/site/notaire";

/* Appelé par le serveur de l'espace notaire (cloterenotaire), jamais par un navigateur.
   Authentification : en-tête Authorization: Bearer <SITE_NOTAIRE_SECRET> (même valeur des deux côtés).
   Réponse : { ok, url } — l'URL connecte le notaire et ouvre l'éditeur de son site. */

function secretValide(req: Request) {
  const attendu = process.env.SITE_NOTAIRE_SECRET ?? "";
  const recu = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (attendu.length < 32 || recu.length !== attendu.length) return false;
  return timingSafeEqual(Buffer.from(recu), Buffer.from(attendu));
}

export async function POST(req: Request) {
  if (!secretValide(req)) return NextResponse.json({ ok: false }, { status: 401 });
  const n = notaireValide(await req.json().catch(() => null));
  if (!n) return NextResponse.json({ ok: false, error: "Données du notaire incomplètes." }, { status: 400 });
  try {
    const { tokenHash } = await preparerAccesNotaire(n);
    // En dev : SITE_NOTAIRE_BASE_URL=http://site.localhost:3000 (le serveur notaire n'a pas accès à site.clotere.fr).
    const base = process.env.SITE_NOTAIRE_BASE_URL || SITE_URL_METIER.notaire;
    return NextResponse.json({ ok: true, url: `${base}/auth/notaire?token_hash=${encodeURIComponent(tokenHash)}` });
  } catch (e) {
    if (e instanceof ConflitCompte) return NextResponse.json({ ok: false, error: e.message }, { status: 409 });
    console.error("[site notaire] accès", (e as Error).message);
    return NextResponse.json({ ok: false, error: "Impossible d'ouvrir l'éditeur pour le moment." }, { status: 500 });
  }
}
