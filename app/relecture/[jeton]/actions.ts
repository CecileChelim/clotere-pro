"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { publierArticle } from "@/lib/seo/publication";
import { esc, prevenirClotere } from "@/lib/mail-compte";

/* Réponses du client sur la page de relecture (lien personnel reçu par e-mail). */

export type EtatRelecture = { ok: boolean; message: string } | null;
const JETON = /^[0-9a-f-]{36}$/i;
const EN_RELECTURE = ["a_relire", "modifs_demandees"];

async function articleDuJeton(jeton: string) {
  if (!JETON.test(jeton)) return null;
  const { data } = await createAdminClient().from("articles").select("id, titre, statut").eq("relecture_jeton", jeton).maybeSingle();
  return data as { id: string; titre: string; statut: string } | null;
}

export async function valider(_: EtatRelecture, fd: FormData): Promise<EtatRelecture> {
  const jeton = String(fd.get("jeton") ?? "");
  const a = await articleDuJeton(jeton);
  if (!a || !EN_RELECTURE.includes(a.statut)) return { ok: false, message: "Cet article n'est plus en relecture." };
  await createAdminClient().from("articles").update({ statut: "valide", valide_par: "client", valide_le: new Date().toISOString() }).eq("id", a.id);
  const r = await publierArticle(a.id);
  revalidatePath(`/relecture/${jeton}`);
  return r.ok && r.url
    ? { ok: true, message: "Merci ! L'article est validé et publié sur votre site." }
    : { ok: true, message: "Merci ! L'article est validé, il sera publié sur votre site très prochainement." };
}

export async function demanderModification(_: EtatRelecture, fd: FormData): Promise<EtatRelecture> {
  const jeton = String(fd.get("jeton") ?? "");
  const commentaire = String(fd.get("commentaire") ?? "").trim().slice(0, 4000);
  if (commentaire.length < 3) return { ok: false, message: "Indiquez ce que vous souhaitez modifier." };
  const a = await articleDuJeton(jeton);
  if (!a || !EN_RELECTURE.includes(a.statut)) return { ok: false, message: "Cet article n'est plus en relecture." };
  await createAdminClient().from("articles").update({ statut: "modifs_demandees", commentaire_client: commentaire }).eq("id", a.id);
  await prevenirClotere(`SEO : modification demandée`,
    `<p>Modification demandée sur « ${esc(a.titre)} » :</p><blockquote>${esc(commentaire).replace(/\n/g, "<br>")}</blockquote><p>À reprendre dans admin.clotere.fr › SEO, puis renvoyer en relecture.</p>`);
  revalidatePath(`/relecture/${jeton}`);
  return { ok: true, message: "Merci, votre demande a bien été transmise. Nous vous renvoyons l'article corrigé." };
}
