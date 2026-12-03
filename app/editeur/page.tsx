import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { cabinetConnecte } from "@/lib/visibilite-serveur";
import { chargerSiteCabinet } from "@/lib/site/serveur";
import { SITE_URL_METIER, type MetierSite } from "@/lib/professions-config";
import { EditeurPleinEcran, type LiensEditeur } from "@/components/mon-site/EditeurPleinEcran";

/* Éditeur du site en plein écran, ouvert dans un nouvel onglet depuis l'espace du professionnel
   (bouton « Modifier mon site »). Notaires : arrivent par /auth/notaire (connexion par jeton). */

export const metadata = { title: "Éditeur de site", robots: { index: false } };

const ESPACE_NOTAIRE = "https://notaire.clotere.fr";

function liensPour(metier: MetierSite, urlPublique: string): LiensEditeur {
  if (metier === "notaire") {
    return {
      retour: { href: `${ESPACE_NOTAIRE}/app/site-internet`, label: "← Espace notaire" },
      urlPublique,
      fiche: { href: `${ESPACE_NOTAIRE}/app/fiche`, label: "votre Fiche Clotere" },
      agenda: { href: `${ESPACE_NOTAIRE}/app/profil?tab=disponibilites`, label: "Paramètres › Disponibilités" },
    };
  }
  return {
    retour: { href: "/dashboard/site", label: metier === "comptable" ? "← Espace expert-comptable" : "← Espace avocat" },
    urlPublique,
    fiche: { href: "/dashboard/fiche", label: "Profil" },
    agenda: { href: "/dashboard/agenda", label: "Agenda" },
  };
}

export default async function EditeurPage() {
  const ctx = await cabinetConnecte();
  if (!ctx) redirect("/login?next=/editeur");
  const s = ctx.cab.offre_site ? await chargerSiteCabinet(ctx.cab.id) : null;
  if (!s) redirect(ctx.cab.profession === "notaire" ? `${ESPACE_NOTAIRE}/app/site-internet` : "/dashboard/site");

  const { data: { user } } = await (await createClient()).auth.getUser();
  const metier = s.rendu.profession;
  const urlPublique = `${SITE_URL_METIER[metier]}/${s.site.slug}`;

  return <EditeurPleinEcran initial={s.rendu} userId={user?.id ?? ctx.pro.id} liens={liensPour(metier, urlPublique)} />;
}
