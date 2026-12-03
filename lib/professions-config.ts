export type Profession = "avocat" | "comptable";

export function professionFromHost(host: string | null | undefined): Profession {
  const h = (host ?? "").split(":")[0];
  if (h.startsWith("comptable.") || h.includes("comptelio")) return "comptable";
  if (h.startsWith("avocat.")) return "avocat";
  return (process.env.DEFAULT_PROFESSION as Profession) || "avocat";
}

export type MotifDraft = {
  libelle: string;
  description: string;
  duree_min: number;
  modes: ("cabinet" | "visio" | "telephone")[];
  prix_type: "gratuit" | "payant" | "non_affiche";
  prix_euros: number | null;
  actif: boolean;
  /** Domaine de la taxonomie (ex. avocat-travail) : détermine les questions posées au client. */
  domaine_id?: string | null;
  questionnaire_actif?: boolean;
  /** Sujets traités (spécialités du domaine) proposés au client sous ce motif. */
  specialite_ids?: string[];
};

type Domaine = { id: string; label: string; description: string };

export const PROFESSIONS: Record<Profession, {
  label: string; labelPluriel: string; brand: string; titre: string;
  domaines: Domaine[]; motifParDefaut: MotifDraft; prefixeMotif: string;
}> = {
  avocat: {
    label: "avocat", labelPluriel: "avocats", brand: "Clotere Avocat", titre: "Maître",
    prefixeMotif: "1ère consultation",
    domaines: [
      { id: "famille", label: "Droit de la famille", description: "Divorce, garde d'enfants, pension alimentaire" },
      { id: "travail", label: "Droit du travail", description: "Licenciement, rupture conventionnelle, prud'hommes" },
      { id: "immobilier", label: "Immobilier & baux", description: "Bail d'habitation ou commercial, loyers impayés, copropriété" },
      { id: "societes", label: "Sociétés", description: "Création, statuts, pacte d'associés, conflit entre associés" },
      { id: "contrats", label: "Contrats commerciaux", description: "Rédaction, relecture, impayés, rupture" },
      { id: "penal", label: "Droit pénal", description: "Garde à vue, plainte, audience" },
      { id: "numerique", label: "Numérique & RGPD", description: "RGPD, contrats informatiques, e-commerce" },
      { id: "pi", label: "Propriété intellectuelle", description: "Dépôt de marque, droits d'auteur, contrefaçon" },
      { id: "fiscal", label: "Droit fiscal", description: "Contrôle fiscal, optimisation, contentieux" },
      { id: "successions", label: "Successions & patrimoine", description: "Héritage, donation, testament" },
      { id: "consommation", label: "Consommation", description: "Litige avec un professionnel, garanties" },
      { id: "dommage", label: "Dommage corporel", description: "Accident, indemnisation" },
    ],
    motifParDefaut: {
      libelle: "Premier échange téléphonique – gratuit", description: "15 minutes pour présenter votre situation",
      duree_min: 15, modes: ["visio", "telephone"], prix_type: "gratuit", prix_euros: null, actif: true,
    },
  },
  comptable: {
    label: "expert-comptable", labelPluriel: "experts-comptables", brand: "Clotere Expert-comptable", titre: "",
    prefixeMotif: "Premier rendez-vous",
    domaines: [
      { id: "creation", label: "Création d'entreprise", description: "Choix du statut, prévisionnel, immatriculation" },
      { id: "changement", label: "Changer d'expert-comptable", description: "Reprise du dossier, lettre de mission" },
      { id: "bilan", label: "Bilan & comptabilité", description: "Tenue, bilan annuel, liasse fiscale" },
      { id: "fiscalite", label: "Fiscalité", description: "TVA, IS, optimisation, contrôle fiscal" },
      { id: "social", label: "Social & paie", description: "Bulletins de paie, embauche, charges sociales" },
      { id: "gestion", label: "Conseil de gestion", description: "Tableaux de bord, trésorerie, financement" },
      { id: "particulier", label: "Particuliers", description: "Déclaration de revenus, LMNP, patrimoine" },
    ],
    motifParDefaut: {
      libelle: "Premier échange – gratuit", description: "20 minutes pour faire le point sur vos besoins",
      duree_min: 20, modes: ["telephone", "visio"], prix_type: "gratuit", prix_euros: null, actif: true,
    },
  },
};

export function motifsDepuisDomaines(p: Profession, ids: string[]): MotifDraft[] {
  const conf = PROFESSIONS[p];
  const parDomaine = conf.domaines.filter((d) => ids.includes(d.id)).map<MotifDraft>((d) => ({
    libelle: `${conf.prefixeMotif} – ${d.label}`, description: d.description,
    duree_min: 30, modes: ["visio", "telephone"], prix_type: "gratuit", prix_euros: null, actif: true, domaine_id: `${p}-${d.id}`,
  }));
  return [{ ...conf.motifParDefaut }, ...parDomaine];
}

/* ---------------------------------------------------------------------------------------------- */
/* Sites internet : un 3e métier, notaire, qui n'a que le site (pas d'espace pro clotere-pro).      */
/* Les notaires gardent leur espace sur notaire.clotere.fr (app cloterenotaire) ; leur site est    */
/* servi par clotere-pro sur site.clotere.fr/<slug>.                                               */

export type MetierSite = Profession | "notaire";

/** Adresse publique des sites, par métier. */
export const SITE_URL_METIER: Record<MetierSite, string> = {
  avocat: "https://avocat.clotere.fr",
  comptable: "https://comptable.clotere.fr",
  notaire: "https://site.clotere.fr",
};

/** Page de présentation de l'offre « site internet » (lien « Site créé avec Clotere »). */
export const OFFRE_SITE_URL: Record<MetierSite, string> = {
  avocat: "https://avocat.clotere.fr/produit/creation-site-internet-avocat",
  comptable: "https://comptable.clotere.fr/produit/creation-site-internet-expert-comptable",
  notaire: "https://notaire.clotere.fr/solutions/creation-site-internet-notaire",
};

/** Métier des sites servis sur cet hôte : site.clotere.fr = notaires, sinon comme professionFromHost. */
export function metierSiteFromHost(host: string | null | undefined): MetierSite {
  const h = (host ?? "").split(":")[0];
  if (h.startsWith("site.")) return "notaire";
  return professionFromHost(h);
}

/** true sur site.clotere.fr (et site.localhost en dev). */
export const estHoteSitesNotaires = (host: string | null | undefined) => (host ?? "").split(":")[0].startsWith("site.");

/** Réglages des métiers pour les sites (titre, domaines proposés). */
export const METIERS_SITE: Record<MetierSite, { label: string; titre: string; domaines: Domaine[] }> = {
  avocat: { label: PROFESSIONS.avocat.label, titre: PROFESSIONS.avocat.titre, domaines: PROFESSIONS.avocat.domaines },
  comptable: { label: PROFESSIONS.comptable.label, titre: PROFESSIONS.comptable.titre, domaines: PROFESSIONS.comptable.domaines },
  notaire: {
    label: "notaire", titre: "Maître",
    // Mêmes catégories que les spécialités de la fiche notaire (Airtable info-notaire › specialites).
    domaines: [
      { id: "immobilier", label: "Immobilier", description: "Achat, vente, avant-contrat, prêt immobilier" },
      { id: "successions", label: "Succession & donation", description: "Règlement de succession, donation, testament" },
      { id: "famille", label: "Droit de la famille", description: "Mariage, PACS, contrat de mariage, divorce" },
      { id: "patrimoine", label: "Gestion de patrimoine", description: "Transmission, démembrement, fiscalité patrimoniale" },
      { id: "entreprise", label: "Droit de l'entreprise", description: "Création de société, cession, bail commercial" },
      { id: "institutionnel", label: "Institutionnel", description: "Collectivités, bailleurs sociaux, promoteurs" },
    ],
  },
};
