import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CIBLE_CNAME, IP_NETLIFY, declarerSurNetlify, normaliserDomaine, verifierDns } from "@/lib/site/domaine";

/* Actions sur le nom de domaine d'un site, partagées par l'espace pro (/api/site/domaine)
   et l'espace notaire (/api/site/notaire/site, via le serveur notaire). */

type SiteDomaine = { id: string; domaine: string | null; domaine_statut: string | null; domaine_connecte_at?: string | null };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, any, any>;

export const CIBLES_DNS = { cname: CIBLE_CNAME, ip: IP_NETLIFY };

export async function enregistrerDomaine(db: Db, site: SiteDomaine, saisie: string) {
  const domaine = normaliserDomaine(saisie);
  if (!domaine) return { ok: false as const, status: 400, error: "Ce nom de domaine n'est pas valide (exemple : etude-dupont.fr)." };
  const { data: pris } = await db.from("sites").select("id").eq("domaine", domaine).neq("id", site.id).maybeSingle();
  if (pris) return { ok: false as const, status: 409, error: "Ce nom de domaine est déjà relié à un autre site." };
  if (site.domaine && site.domaine !== domaine && site.domaine_statut === "connecte") await declarerSurNetlify(site.domaine, "retrait");
  const { error } = await db.from("sites").update({ domaine, domaine_statut: "attente", domaine_verifie_at: null, domaine_connecte_at: null }).eq("id", site.id);
  if (error) return { ok: false as const, status: 500, error: "Enregistrement impossible, réessayez." };
  return { ok: true as const, domaine, statut: "attente", cibles: CIBLES_DNS };
}

export async function verifierDomaine(db: Db, site: SiteDomaine) {
  if (!site.domaine) return { ok: true as const, domaine: null, statut: null, cibles: CIBLES_DNS };
  const verif = await verifierDns(site.domaine);
  const maintenant = new Date().toISOString();
  let statut = site.domaine_statut ?? "attente";
  if (verif.www.ok && statut !== "connecte") {
    const netlify = await declarerSurNetlify(site.domaine, "ajout");
    if (!netlify.ok) console.warn("[domaine] déclaration Netlify :", netlify.raison);
    statut = "connecte";
  }
  await db.from("sites").update({
    domaine_statut: statut, domaine_verifie_at: maintenant,
    ...(statut === "connecte" && !site.domaine_connecte_at ? { domaine_connecte_at: maintenant } : {}),
  }).eq("id", site.id);
  return { ok: true as const, domaine: site.domaine, statut, verif, cibles: CIBLES_DNS };
}

export async function deconnecterDomaine(db: Db, site: SiteDomaine) {
  if (site.domaine && site.domaine_statut === "connecte") await declarerSurNetlify(site.domaine, "retrait");
  await db.from("sites").update({ domaine: null, domaine_statut: null, domaine_verifie_at: null, domaine_connecte_at: null }).eq("id", site.id);
  return { ok: true as const };
}
