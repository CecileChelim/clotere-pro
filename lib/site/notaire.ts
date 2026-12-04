import "server-only";
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { slugProLibre } from "@/lib/slug";
import { METIERS_SITE } from "@/lib/professions-config";
import { contenuParDefaut } from "@/lib/site/contenu";
import { slugDisponible } from "@/lib/site/serveur";
import { SECTIONS_PAR_DEFAUT } from "@/lib/site/types";

/* Pont avec l'espace notaire (app cloterenotaire, données Airtable).
   Les notaires n'ont pas de compte clotere-pro : à chaque clic sur « Modifier mon site », le serveur
   notaire nous envoie ses données (secret partagé). On crée ou met à jour son compte Supabase, son
   cabinet (= l'étude), sa fiche et, la première fois, son site ; puis on renvoie un jeton de connexion
   à usage unique qui ouvre l'éditeur sans mot de passe. */

export type NotaireEntrant = {
  email: string;
  prenom: string;
  nom: string;
  photo: string | null;
  specialites: string[];            // libellés Airtable (info-notaire › specialites / domaine_competences)
  etude: {
    airtableId: string;             // enregistrement « etudes » d'Airtable
    nom: string;
    adresse: string;                // « 25 Rue Jean Moulin, 35000 Rennes, France »
    telephone: string;
  };
  lienRdv: string | null;           // https://rendez-vous.clotere.fr/<étude>
  googleUrl: string | null;         // etudes › google_maps_url (fiche Google de l'étude)
};

const s = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function notaireValide(x: unknown): NotaireEntrant | null {
  const o = (x ?? {}) as Record<string, unknown>;
  const e = (o.etude ?? {}) as Record<string, unknown>;
  const email = s(o.email, 160).toLowerCase();
  const n: NotaireEntrant = {
    email, prenom: s(o.prenom, 60), nom: s(o.nom, 60),
    photo: /^https:\/\/\S+$/.test(s(o.photo, 500)) ? s(o.photo, 500) : null,
    specialites: Array.isArray(o.specialites) ? o.specialites.filter((v): v is string => typeof v === "string").slice(0, 20) : [],
    etude: { airtableId: s(e.airtableId, 30), nom: s(e.nom, 120), adresse: s(e.adresse, 200), telephone: s(e.telephone, 30) },
    lienRdv: /^https:\/\/\S+$/.test(s(o.lienRdv, 300)) ? s(o.lienRdv, 300) : null,
    googleUrl: /^https:\/\/\S+$/.test(s(o.googleUrl, 2000)) ? s(o.googleUrl, 2000) : null,
  };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(n.email) || !/^rec[A-Za-z0-9]{14}$/.test(n.etude.airtableId) || !n.nom) return null;
  return n;
}

/** « 25 Rue Jean Moulin, 35000 Rennes, France » → rue, code postal, ville. */
export function decouperAdresse(adresse: string) {
  const m = adresse.match(/^(.*?),?\s*(\d{5})\s+([^,]+)/);
  if (!m) return { rue: adresse, codePostal: "", ville: "" };
  return { rue: m[1].replace(/,\s*$/, "").trim(), codePostal: m[2], ville: m[3].trim() };
}

/** Spécialités Airtable → domaines du site notaire. */
const CORRESPONDANCE: [RegExp, string][] = [
  [/immobili/i, "immobilier"],
  [/succession|donation|testament/i, "successions"],
  [/famille|pacs|mariage/i, "famille"],
  [/patrimoine|fiscal/i, "patrimoine"],
  [/entreprise|soci[eé]t|march?and/i, "entreprise"],
  [/institution/i, "institutionnel"],
];
export function domainesNotaire(libelles: string[]): string[] {
  const ids = new Set<string>();
  for (const l of libelles) for (const [re, id] of CORRESPONDANCE) if (re.test(l)) ids.add(id);
  return METIERS_SITE.notaire.domaines.map((d) => d.id).filter((id) => ids.has(id));
}

export class ConflitCompte extends Error {}

/**
 * Prépare l'accès du notaire à l'éditeur : compte, cabinet, fiche, site.
 * Renvoie le jeton (hashed_token) à échanger sur /auth/notaire.
 */
export async function preparerAccesNotaire(n: NotaireEntrant) {
  const db = createAdminClient();

  // 1. Compte Supabase (créé sans mot de passe ; la connexion se fait par jeton).
  await db.auth.admin.createUser({ email: n.email, email_confirm: true, user_metadata: { profession: "notaire" } }).catch(() => null);
  const { data: lien, error: errLien } = await db.auth.admin.generateLink({ type: "magiclink", email: n.email });
  if (errLien || !lien?.user || !lien.properties?.hashed_token) throw new Error(`lien : ${errLien?.message ?? "inconnu"}`);
  const userId = lien.user.id;

  const { rue, codePostal, ville } = decouperAdresse(n.etude.adresse);
  const domaines = domainesNotaire(n.specialites);

  // 2. Cabinet = l'étude. Coordonnées toujours reprises d'Airtable (elles se modifient dans l'espace notaire).
  const coord = { nom: n.etude.nom || `Étude ${n.nom}`, adresse: rue || null, code_postal: codePostal || null, ville: ville || null, telephone: n.etude.telephone || null };
  const { data: cabExistant } = await db.from("cabinets").select("id, google_business_url").eq("airtable_etude_id", n.etude.airtableId).maybeSingle();
  let cabinetId = cabExistant?.id as string | undefined;
  // Fiche Google : reprise d'Airtable tant que le notaire n'en a pas saisi une dans l'éditeur.
  const google = n.googleUrl && !cabExistant?.google_business_url ? { google_business_url: n.googleUrl, google_reviews_url: n.googleUrl } : {};
  if (cabinetId) {
    await db.from("cabinets").update({ ...coord, ...google, offre_site: true, offre_rdv: true, subscription_status: "actif" }).eq("id", cabinetId);
  } else {
    const { data: cab, error } = await db.from("cabinets").insert({
      ...coord, ...google, profession: "notaire", airtable_etude_id: n.etude.airtableId, owner_auth_user_id: userId,
      // L'abonnement est géré côté espace notaire (module « site ») : ici le site est simplement actif.
      offre_site: true, offre_site_depuis: new Date().toISOString().slice(0, 10), offre_rdv: true, subscription_status: "actif",
    }).select("id").single();
    if (error || !cab) throw new Error(`cabinet : ${error?.message}`);
    cabinetId = cab.id as string;
  }

  // 3. Fiche du notaire (un compte = un professionnel).
  const { data: proExistant } = await db.from("professionals").select("id, profession, cabinet_id").eq("auth_user_id", userId).maybeSingle();
  if (proExistant && proExistant.profession !== "notaire") throw new ConflitCompte("Cette adresse e-mail est déjà utilisée par un compte avocat ou expert-comptable.");
  let proId = proExistant?.id as string | undefined;
  const fiche = { prenom: n.prenom, nom: n.nom, email: n.email, telephone: n.etude.telephone || null, ville: ville || null, cabinet: coord.nom, photo_url: n.photo, domaines };
  if (proId) {
    await db.from("professionals").update({ ...fiche, cabinet_id: cabinetId }).eq("id", proId);
  } else {
    const { count } = await db.from("professionals").select("id", { count: "exact", head: true }).eq("cabinet_id", cabinetId);
    const { data: pro, error } = await db.from("professionals").insert({
      ...fiche, auth_user_id: userId, slug: await slugProLibre(db, n.prenom, n.nom), cabinet_id: cabinetId,
      role: count ? "membre" : "titulaire", profession: "notaire", onboarding_step: "termine",
    }).select("id").single();
    if (error || !pro) throw new Error(`professionnel : ${error?.message}`);
    proId = pro.id as string;
  }

  // 4. Site : créé au premier passage, avec des textes types ; ensuite seul le lien de rdv est tenu à jour.
  const { data: site } = await db.from("sites").select("id, slug").eq("cabinet_id", cabinetId).maybeSingle();
  if (site) {
    await db.from("sites").update({ lien_rdv_externe: n.lienRdv }).eq("id", site.id);
  } else {
    const slug = await slugDisponible(n.prenom, n.nom, ville, codePostal, domaines[0], "notaire");
    const contenu = contenuParDefaut({ profession: "notaire", prenom: n.prenom, nom: n.nom, cabinet: coord.nom, ville, taille: "petit", domaines, formule: "rdv" });
    const { error } = await db.from("sites").insert({
      cabinet_id: cabinetId, professional_id: proId, profession: "notaire", slug, template: "light", palette: "sauge",
      sections: SECTIONS_PAR_DEFAUT, contenu, taille: "petit", email_contact: n.email, lien_rdv_externe: n.lienRdv,
    });
    if (error) throw new Error(`site : ${error.message}`);
  }

  return { tokenHash: lien.properties.hashed_token };
}

/** Appel du serveur notaire : en-tête Authorization: Bearer <SITE_NOTAIRE_SECRET>. */
export function secretValide(req: Request) {
  const attendu = process.env.SITE_NOTAIRE_SECRET ?? "";
  const recu = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (attendu.length < 32 || recu.length !== attendu.length) return false;
  return timingSafeEqual(Buffer.from(recu), Buffer.from(attendu));
}
