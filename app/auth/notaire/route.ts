import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";

// Connexion d'un notaire venu de son espace (lien à usage unique créé par /api/site/notaire/acces) puis ouverture de l'éditeur.
// La redirection reste sur l'hôte appelé (site.clotere.fr, ou site.localhost en dev) : c'est là que le cookie de session est posé.
// (request.url ne convient pas : en dev, Next y remplace l'hôte par localhost.)
export async function GET(request: Request) {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? new URL(request.url).host;
  const proto = h.get("x-forwarded-proto") ?? (host.includes("localhost") ? "http" : "https");
  const origin = `${proto}://${host}`;

  const tokenHash = new URL(request.url).searchParams.get("token_hash");
  if (tokenHash) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: tokenHash });
    if (!error) return NextResponse.redirect(`${origin}/editeur`);
    console.warn("[auth notaire]", error.message);
  }
  return NextResponse.redirect("https://notaire.clotere.fr/app/site-internet?erreur=lien");
}
