import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { envoyerMail } from "@/lib/envoi-mail";
import { adresseClotere } from "@/lib/expediteur";
import { esc, prevenirClotere } from "@/lib/mail-compte";
import { dechiffrer } from "@/lib/chiffrement";
import { markdownVersHtml } from "@/lib/markdown";
import { limiteRelecture } from "@/lib/visibilite";
import { urlArticle } from "@/lib/seo/articles";
import type { MetierSite } from "@/lib/professions-config";

/* Accompagnement SEO (table « articles », réglages « seo_reglages »), en complément de lib/visibilite-serveur :
   - notaires (airtable_notaire_id) : e-mail de relecture avec lien personnel, validation automatique à 7 jours
     (les avocats / comptables sont prévenus et validés par tachesVisibilite, relecture dans leur espace) ;
   - tous : publication automatique des articles validés selon seo_reglages.cible (clotere | wordpress).
     cible « manuel » (ou pas de réglage) : l'article reste validé, Clotere le publie et renseigne l'URL dans l'admin. */

type Reglage = {
  cabinet_id: string | null; airtable_notaire_id: string | null; nom: string | null; contact_prenom: string | null; contact_email: string | null;
  cible: "clotere" | "wordpress" | "manuel" | null; site_id: string | null; site_url: string | null;
  wp_utilisateur: string | null; wp_mot_de_passe_chiffre: string | null;
};
type Article = {
  id: string; cabinet_id: string | null; airtable_notaire_id: string | null; titre: string; slug: string | null;
  meta_description: string | null; contenu: string; image_url: string | null; statut: string; relecture_jeton: string;
  pousse_le: string; wp_post_id: number | null; publie_le: string | null;
};

const COLS_REGLAGE = "cabinet_id, airtable_notaire_id, nom, contact_prenom, contact_email, cible, site_id, site_url, wp_utilisateur, wp_mot_de_passe_chiffre";
const COLS_ARTICLE = "id, cabinet_id, airtable_notaire_id, titre, slug, meta_description, contenu, image_url, statut, relecture_jeton, pousse_le, wp_post_id, publie_le";

/** Adresse des pages de relecture sans connexion. */
export const urlRelecture = (jeton: string) => `${process.env.SEO_RELECTURE_BASE_URL || "https://site.clotere.fr"}/relecture/${jeton}`;

async function reglageDe(a: { cabinet_id: string | null; airtable_notaire_id: string | null }): Promise<Reglage | null> {
  const db = createAdminClient();
  const q = db.from("seo_reglages").select(COLS_REGLAGE);
  const { data } = a.cabinet_id ? await q.eq("cabinet_id", a.cabinet_id).maybeSingle() : await q.eq("airtable_notaire_id", a.airtable_notaire_id).maybeSingle();
  return (data as Reglage | null) ?? null;
}

const dateLongue = (d: Date) => d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });

function mailRelecture(r: Reglage, liste: Article[]) {
  const n = liste.length;
  const limite = dateLongue(limiteRelecture(liste[0].pousse_le));
  const lignes = liste.map((a) => `<tr><td style="padding:10px 14px;background:#f5f3ff;border-radius:10px">
      <p style="margin:0 0 6px;font-weight:600;color:#18181b">${esc(a.titre)}</p>
      <a href="${urlRelecture(a.relecture_jeton)}" style="color:#4f46e5;font-weight:600;font-size:14px">Relire l'article →</a></td></tr><tr><td style="height:8px"></td></tr>`).join("");
  return `<!doctype html><html lang="fr"><body style="margin:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
  <table role="presentation" width="100%" style="background:#f4f4f5;padding:32px 12px"><tr><td align="center">
    <table role="presentation" width="100%" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden">
      <tr><td style="height:4px;background:#4f46e5"></td></tr>
      <tr><td style="padding:24px 32px 0;font-size:15px;font-weight:700;color:#18181b">Clotere</td></tr>
      <tr><td style="padding:16px 32px 32px;color:#3f3f46;font-size:15px;line-height:1.6">
        <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;color:#18181b">${n > 1 ? `${n} articles à relire` : "Un article à relire"}</h1>
        <p style="margin:0 0 12px">Bonjour${r.contact_prenom ? ` ${esc(r.contact_prenom)}` : ""},</p>
        <p style="margin:0 0 16px">${n > 1 ? "Vos nouveaux articles sont prêts" : "Votre nouvel article est prêt"} pour ${esc(r.nom ?? "votre étude")}. Relisez, puis validez ou demandez une modification, en un clic.</p>
        <table role="presentation" width="100%">${lignes}</table>
        <p style="margin:16px 0 0">Sans retour de votre part, ${n > 1 ? "ils seront publiés" : "il sera publié"} automatiquement le <strong>${esc(limite)}</strong>.</p>
      </td></tr>
    </table>
    <p style="max-width:560px;margin:16px auto 0;color:#a1a1aa;font-size:12px;text-align:center">Accompagnement SEO · Clotere SAS</p>
  </td></tr></table></body></html>`;
}

/** Publie sur le site du client selon le réglage. null = publication manuelle (rien à faire ici). */
async function publierSurSite(r: Reglage | null, a: Article): Promise<{ url: string; wpId?: number } | null> {
  // Sans réglage : site Clotere du cabinet (défaut). Notaires : le site est renseigné dans les réglages (admin).
  if (!r) r = { cabinet_id: a.cabinet_id, airtable_notaire_id: a.airtable_notaire_id, nom: null, contact_prenom: null, contact_email: null, cible: a.cabinet_id ? "clotere" : "manuel", site_id: null, site_url: null, wp_utilisateur: null, wp_mot_de_passe_chiffre: null };
  if (!r.cible || r.cible === "manuel") return null;
  if (!a.slug) throw new Error("Article sans adresse (slug)");
  if (r.cible === "clotere") {
    const db = createAdminClient();
    const q = db.from("sites").select("id, slug, profession, domaine, domaine_statut");
    const { data: site } = r.site_id ? await q.eq("id", r.site_id).maybeSingle() : a.cabinet_id ? await q.eq("cabinet_id", a.cabinet_id).maybeSingle() : { data: null };
    if (!site) throw new Error("Site Clotere introuvable");
    return { url: urlArticle(site as { id: string; slug: string; profession: MetierSite; domaine: string | null; domaine_statut: string | null }, a.slug) };
  }
  // WordPress : API REST + mot de passe d'application (Utilisateurs › Profil › Mots de passe d'application).
  if (!r.site_url || !r.wp_utilisateur || !r.wp_mot_de_passe_chiffre) throw new Error("Accès WordPress incomplet (adresse, utilisateur, mot de passe d'application)");
  const base = r.site_url.replace(/\/+$/, "");
  const auth = Buffer.from(`${r.wp_utilisateur}:${dechiffrer(r.wp_mot_de_passe_chiffre)}`).toString("base64");
  const contenu = (a.image_url ? `<p><img src="${esc(a.image_url)}" alt="" /></p>\n` : "") + markdownVersHtml(a.contenu);
  const res = await fetch(`${base}/wp-json/wp/v2/posts${a.wp_post_id ? `/${a.wp_post_id}` : ""}`, {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
    body: JSON.stringify({ title: a.titre, content: contenu, excerpt: a.meta_description ?? "", slug: a.slug, status: "publish" }),
  });
  const j = (await res.json().catch(() => ({}))) as { id?: number; link?: string; message?: string };
  if (!res.ok || !j.id) throw new Error(`WordPress ${res.status} : ${j.message ?? "réponse inattendue"}`);
  return { url: j.link ?? `${base}/${a.slug}/`, wpId: j.id };
}

/** Publie un article validé. Sans cible automatique, il reste « valide » (publication à la main). */
export async function publierArticle(articleId: string) {
  const db = createAdminClient();
  const { data } = await db.from("articles").select(COLS_ARTICLE).eq("id", articleId).maybeSingle();
  const a = data as Article | null;
  if (!a) return { ok: false as const, erreur: "Article introuvable" };
  const r = await reglageDe(a);
  try {
    const res = await publierSurSite(r, a);
    if (!res) return { ok: true as const, url: null, manuel: true };
    await db.from("articles").update({
      statut: "publie", publie_le: a.publie_le ?? new Date().toISOString(), url_publication: res.url, erreur_publication: null,
      ...(res.wpId ? { wp_post_id: res.wpId } : {}),
    }).eq("id", a.id);
    return { ok: true as const, url: res.url };
  } catch (e) {
    const erreur = e instanceof Error ? e.message : String(e);
    await db.from("articles").update({ statut: "erreur", erreur_publication: erreur }).eq("id", a.id);
    await prevenirClotere(`SEO : publication échouée (${r?.nom ?? "client"})`, `<p>L'article « ${esc(a.titre)} » n'a pas pu être publié.</p><p>${esc(erreur)}</p>`);
    return { ok: false as const, erreur };
  }
}

/** Tâche horaire (en plus de tachesVisibilite). */
export async function tachesSeo() {
  const db = createAdminClient();
  const res = { relecturesNotaires: 0, validesAutoNotaires: 0, publies: 0, erreurs: 0 };

  // 1. Notaires : e-mail de relecture (un par notaire, tous ses nouveaux articles).
  const { data: nouveaux, error } = await db.from("articles").select(COLS_ARTICLE)
    .eq("statut", "a_relire").is("notifie_le", null).is("cabinet_id", null).not("airtable_notaire_id", "is", null);
  if (error) { console.warn("[seo]", error.message); return { seo: { erreur: error.message } }; }
  const parNotaire = new Map<string, Article[]>();
  for (const a of (nouveaux ?? []) as Article[]) parNotaire.set(a.airtable_notaire_id!, [...(parNotaire.get(a.airtable_notaire_id!) ?? []), a]);
  for (const [notaireId, liste] of parNotaire) {
    const r = await reglageDe({ cabinet_id: null, airtable_notaire_id: notaireId });
    if (!r?.contact_email) { console.warn("[seo] notaire sans e-mail de relecture", notaireId); continue; }
    const n = liste.length;
    const { envoye, erreur } = await envoyerMail({
      nomExpediteur: "Clotere", replyTo: { email: adresseClotere(), name: "Clotere" }, to: r.contact_email,
      sujet: n > 1 ? `${n} articles à relire` : `Votre article à relire : ${liste[0].titre}`, html: mailRelecture(r, liste),
    });
    if (!envoye) { console.error("[seo] e-mail de relecture", erreur); continue; }
    await db.from("articles").update({ notifie_le: new Date().toISOString() }).in("id", liste.map((a) => a.id));
    res.relecturesNotaires += n;
  }

  // 2. Notaires : validation automatique 7 jours après l'envoi en relecture.
  const seuil = new Date(Date.now() - 7 * 86400000).toISOString();
  const { data: enRetard } = await db.from("articles").select("id").eq("statut", "a_relire").is("cabinet_id", null).lte("pousse_le", seuil);
  if (enRetard?.length) {
    await db.from("articles").update({ statut: "valide", valide_auto: true, valide_par: "automatique", valide_le: new Date().toISOString() }).in("id", enRetard.map((a) => a.id));
    res.validesAutoNotaires = enRetard.length;
  }

  // 3. Publication automatique des articles validés (cible clotere / wordpress).
  const { data: aPublier } = await db.from("articles").select("id").eq("statut", "valide").not("slug", "is", null).limit(50);
  for (const a of aPublier ?? []) {
    const r = await publierArticle(a.id);
    if (!r.ok) res.erreurs++; else if (r.url) res.publies++;
  }
  return { seo: res };
}
