"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SiteRenderer } from "@/components/mon-site/SiteRenderer";
import { ChoixUnsplash } from "@/components/mon-site/ChoixUnsplash";
import { Champ, Interrupteur, Liste, Photo, champCls } from "@/components/mon-site/champs";
import { PALETTES } from "@/lib/site/palettes";
import { PRIX } from "@/lib/tarifs";
import { SECTIONS, TEMPLATES, type Contenu, type SectionId, type SiteRendu, type TemplateId } from "@/lib/site/types";

/* Éditeur du site en plein écran (avocats, experts-comptables, notaires) — maquette Figma
   « Site internet (activé) · Éditeur plein écran ».
   À gauche le site, cliquable section par section ; à droite le panneau de la section choisie.
   Enregistrement automatique : chaque modification part en ligne quelques instants après. */

type Etat = { template: TemplateId; palette: string; sections: SectionId[]; contenu: Contenu; couverture: string | null; portrait: string | null; complement: string; email: string };
type Onglet = "textes" | "design";
type Zone = "hero" | SectionId;
type Sauve = "ok" | "attente" | "envoi" | "erreur";

export type LiensEditeur = {
  retour: { href: string; label: string };
  urlPublique: string;
  /** Où se modifient nom, adresse, téléphone (et honoraires / avis pour les avocats et comptables). */
  fiche: { href: string; label: string };
  agenda: { href: string; label: string } | null;
};

const LIBELLES_ZONES: Record<Zone, string> = {
  hero: "En-tête", apropos: "À propos", domaines: "Domaines", approche: "Approche", methode: "Méthode",
  honoraires: "Honoraires", avis: "Avis Google", faq: "FAQ", actualites: "Actualités", contact: "Contact",
};

export function EditeurPleinEcran({ initial, userId, liens }: {
  initial: SiteRendu; userId: string; liens: LiensEditeur;
}) {
  const [e, setE] = useState<Etat>({
    template: initial.template, palette: initial.palette, sections: initial.sections, contenu: initial.contenu,
    couverture: initial.couverture, portrait: initial.pro.photo, complement: initial.cabinet.complement ?? "", email: initial.cabinet.email ?? "",
  });
  const [onglet, setOnglet] = useState<Onglet>("textes");
  const [zone, setZone] = useState<Zone | null>("hero");
  const [ecran, setEcran] = useState<"ordi" | "mobile">("ordi");
  const [sauve, setSauve] = useState<Sauve>("ok");
  const [unsplash, setUnsplash] = useState(false);
  // Note et nombre d'avis renvoyés par Google après l'enregistrement du lien de la fiche (aperçu).
  const [avisGoogle, setAvisGoogle] = useState<{ note: number | null; nb: number | null; url: string | null } | null>(null);

  const maj = (p: Partial<Etat>) => setE((x) => ({ ...x, ...p }));
  const majC = <K extends keyof Contenu>(k: K, v: Contenu[K]) => setE((x) => ({ ...x, contenu: { ...x.contenu, [k]: v } }));

  // ── Enregistrement automatique ──────────────────────────────────────────
  const version = useRef(0);
  const premier = useRef(true);
  const enregistrer = useCallback(async (etat: Etat, v: number) => {
    setSauve("envoi");
    const r = await fetch("/api/site", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        template: etat.template, palette: etat.palette, sections: etat.sections, contenu: etat.contenu,
        photo_couverture: etat.couverture, photo_portrait: etat.portrait, complement_adresse: etat.complement, email_contact: etat.email,
      }),
    }).catch(() => null);
    if (v === version.current) setSauve(r?.ok ? "ok" : "erreur");
  }, []);
  useEffect(() => {
    if (premier.current) { premier.current = false; return; }
    const v = ++version.current;
    setSauve("attente");
    const t = setTimeout(() => enregistrer(e, v), 800);
    return () => clearTimeout(t);
  }, [e, enregistrer]);
  useEffect(() => {
    const avant = (ev: BeforeUnloadEvent) => { if (sauve !== "ok") ev.preventDefault(); };
    window.addEventListener("beforeunload", avant);
    return () => window.removeEventListener("beforeunload", avant);
  }, [sauve]);

  const rendu: SiteRendu = useMemo(() => ({
    ...initial, template: e.template, palette: e.palette, sections: e.sections, contenu: e.contenu, couverture: e.couverture,
    pro: { ...initial.pro, photo: e.portrait }, cabinet: { ...initial.cabinet, complement: e.complement || null, email: e.email || null }, apercu: true,
    avis: avisGoogle ? { ...initial.avis, ...avisGoogle } : initial.avis,
  }), [initial, e, avisGoogle]);

  const c = e.contenu;
  const actif = (s: SectionId) => e.sections.includes(s);
  const zones: Zone[] = ["hero", ...SECTIONS.map((s) => s.id).filter((s) => actif(s) && (s !== "actualites" || initial.formule === "rdv"))];
  const choisirZone = (z: Zone) => { setZone(z); setOnglet("textes"); };

  const statut = sauve === "ok" ? { t: "Enregistré automatiquement ✓", cls: "text-emerald-600" }
    : sauve === "erreur" ? { t: "Échec de l'enregistrement, réessai à la prochaine modification", cls: "text-red-600" }
    : { t: "Enregistrement…", cls: "text-zinc-500" };

  const suggestionsPhotos = initial.profession === "avocat"
    ? ["bureau d'avocat", "bibliothèque juridique", "salle de réunion", initial.cabinet.ville || "ville", "bureau lumineux"]
    : initial.profession === "notaire"
    ? ["étude notariale", "signature de contrat", "remise de clés maison", initial.cabinet.ville || "ville", "bureau lumineux"]
    : ["bureau moderne", "réunion de travail", "espace de travail", initial.cabinet.ville || "ville", "bureau lumineux"];

  const lien = (l: { href: string; label: string }) => <a href={l.href} target={l.href.startsWith("http") ? "_blank" : undefined} rel="noopener" className="underline">{l.label}</a>;

  // ── Champs de chaque section ────────────────────────────────────────────
  function champsZone(z: Zone) {
    switch (z) {
      case "hero": return (<>
        <Champ l="Sur-titre" v={c.hero.surtitre} on={(v) => majC("hero", { ...c.hero, surtitre: v })} />
        <Champ l="Titre" v={c.hero.titre} on={(v) => majC("hero", { ...c.hero, titre: v })} long />
        <Champ l="Accroche" v={c.hero.accroche} on={(v) => majC("hero", { ...c.hero, accroche: v })} long />
        <Photo l="Image de couverture" v={e.couverture} userId={userId}
          on={(v) => maj({ couverture: v, contenu: { ...c, credits: { couverture: "", couvertureLien: "" } } })}
          enfants={<button type="button" onClick={() => setUnsplash((x) => !x)} className="rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-[12px] font-bold text-zinc-900 hover:bg-zinc-50">Photos libres</button>} />
        {unsplash && <ChoixUnsplash suggestions={suggestionsPhotos}
          onChoix={(url, auteur, lienAuteur) => maj({ couverture: url, contenu: { ...c, credits: { couverture: auteur, couvertureLien: lienAuteur } } })} />}
        {e.template !== "light" && (
          <div className="space-y-2">
            <p className="text-[12px] font-semibold text-zinc-600">Chiffres clés</p>
            {c.chiffres.map((x, i) => (
              <div key={i} className="grid grid-cols-[72px_1fr] gap-2">
                <input className={champCls} value={x.valeur} onChange={(ev) => majC("chiffres", c.chiffres.map((y, j) => (j === i ? { ...y, valeur: ev.target.value } : y)))} />
                <input className={champCls} value={x.label} onChange={(ev) => majC("chiffres", c.chiffres.map((y, j) => (j === i ? { ...y, label: ev.target.value } : y)))} />
              </div>
            ))}
          </div>
        )}
      </>);
      case "apropos": return (<>
        <Champ l="Titre" v={c.apropos.titre} on={(v) => majC("apropos", { ...c.apropos, titre: v })} />
        <Champ l="Présentation" v={c.apropos.texte} on={(v) => majC("apropos", { ...c.apropos, texte: v })} long />
        <Champ l="Deuxième paragraphe" v={c.apropos.texte2} on={(v) => majC("apropos", { ...c.apropos, texte2: v })} long />
        <Champ l="Signature" v={c.apropos.signature} on={(v) => majC("apropos", { ...c.apropos, signature: v })} />
        <Photo l="Portrait" v={e.portrait} userId={userId} on={(v) => maj({ portrait: v })} />
      </>);
      case "domaines": return (<>
        <Champ l="Titre" v={c.domaines.titre} on={(v) => majC("domaines", { ...c.domaines, titre: v })} />
        <Champ l="Introduction" v={c.domaines.intro} on={(v) => majC("domaines", { ...c.domaines, intro: v })} />
        <Liste items={c.domaines.items} vide={{ titre: "", texte: "" }} max={8} libelleAjout="Ajouter un domaine"
          on={(items) => majC("domaines", { ...c.domaines, items })}
          rendu={(x, set) => <><input className={champCls} placeholder="Titre" value={x.titre} onChange={(ev) => set({ ...x, titre: ev.target.value })} /><textarea rows={2} className={champCls} placeholder="Description" value={x.texte} onChange={(ev) => set({ ...x, texte: ev.target.value })} /></>} />
      </>);
      case "approche": return (<>
        <Champ l="Titre" v={c.approche.titre} on={(v) => majC("approche", { ...c.approche, titre: v })} />
        <Champ l="Texte" v={c.approche.texte} on={(v) => majC("approche", { ...c.approche, texte: v })} long />
        {c.approche.points.map((p, i) => <Champ key={i} l={`Point fort ${i + 1}`} v={p} on={(v) => majC("approche", { ...c.approche, points: c.approche.points.map((y, j) => (j === i ? v : y)) })} />)}
      </>);
      case "methode": return (<>
        <Champ l="Titre" v={c.methode.titre} on={(v) => majC("methode", { ...c.methode, titre: v })} />
        <Liste items={c.methode.etapes} vide={{ titre: "", texte: "" }} max={6} libelleAjout="Ajouter une étape"
          on={(etapes) => majC("methode", { ...c.methode, etapes })}
          rendu={(x, set) => <><input className={champCls} placeholder="Étape" value={x.titre} onChange={(ev) => set({ ...x, titre: ev.target.value })} /><textarea rows={2} className={champCls} placeholder="Description" value={x.texte} onChange={(ev) => set({ ...x, texte: ev.target.value })} /></>} />
      </>);
      case "honoraires": return (<>
        <Champ l="Titre" v={c.honoraires.titre} on={(v) => majC("honoraires", { ...c.honoraires, titre: v })} />
        <Champ l="Texte" v={c.honoraires.texte} on={(v) => majC("honoraires", { ...c.honoraires, texte: v })} long />
        {initial.profession !== "notaire" && <p className="text-[11px] text-zinc-500">Modes de facturation, moyens de paiement et services : dans {lien(liens.fiche)}.</p>}
      </>);
      case "avis": return (<>
        <Champ l="Titre" v={c.avis.titre} on={(v) => majC("avis", { titre: v })} />
        <FicheGoogle initiale={initial.avis.url} onTrouvee={setAvisGoogle} />
        <p className="text-[11px] text-zinc-500">Votre note et vos avis (4★ et plus) viennent de votre fiche Google. Sans avis Google, la section est masquée.</p>
      </>);
      case "faq": return (<>
        <Champ l="Titre" v={c.faq.titre} on={(v) => majC("faq", { ...c.faq, titre: v })} />
        <Liste items={c.faq.items} vide={{ q: "", r: "" }} max={10} libelleAjout="Ajouter une question"
          on={(items) => majC("faq", { ...c.faq, items })}
          rendu={(x, set) => <><input className={champCls} placeholder="Question" value={x.q} onChange={(ev) => set({ ...x, q: ev.target.value })} /><textarea rows={3} className={champCls} placeholder="Réponse" value={x.r} onChange={(ev) => set({ ...x, r: ev.target.value })} /></>} />
      </>);
      case "actualites": return (<>
        <Champ l="Titre" v={c.actualites.titre} on={(v) => majC("actualites", { ...c.actualites, titre: v })} />
        <Liste items={c.actualites.items} vide={{ titre: "", date: new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }), texte: "" }} max={12} libelleAjout="Ajouter un article"
          on={(items) => majC("actualites", { ...c.actualites, items })}
          rendu={(x, set) => <><input className={champCls} placeholder="Titre de l'article" value={x.titre} onChange={(ev) => set({ ...x, titre: ev.target.value })} /><input className={champCls} placeholder="Date" value={x.date} onChange={(ev) => set({ ...x, date: ev.target.value })} /><textarea rows={6} className={champCls} placeholder="Texte" value={x.texte} onChange={(ev) => set({ ...x, texte: ev.target.value })} /></>} />
        <p className="text-[11px] text-zinc-500">Les 3 derniers articles s&apos;affichent sur la page d&apos;accueil.</p>
      </>);
      case "contact": return (<>
        <Champ l="Titre" v={c.contact.titre} on={(v) => majC("contact", { ...c.contact, titre: v })} />
        <Champ l="Texte" v={c.contact.texte} on={(v) => majC("contact", { ...c.contact, texte: v })} long />
        <Champ l="Horaires" v={c.contact.horaires} on={(v) => majC("contact", { ...c.contact, horaires: v })} />
        <Champ l="E-mail affiché sur le site" v={e.email} on={(v) => maj({ email: v })} />
        <Champ l="Complément d'adresse" v={e.complement} on={(v) => maj({ complement: v })} />
        <p className="text-[11px] text-zinc-500">
          Nom, adresse et téléphone se modifient dans {lien(liens.fiche)}.
          {liens.agenda && <> Motifs de rendez-vous et horaires : {lien(liens.agenda)}.</>}
        </p>
      </>);
    }
  }

  return (
    <div className="flex h-screen flex-col bg-zinc-100 font-sans text-zinc-950">
      {/* ── Barre d'édition ── */}
      <header className="flex h-[61px] shrink-0 items-center gap-4 border-b border-zinc-200 bg-white px-5">
        <a href={liens.retour.href} className="shrink-0 text-[13px] font-semibold text-zinc-700 hover:text-zinc-950">{liens.retour.label}</a>
        <span className="h-7 w-px bg-zinc-200" />
        <div className="min-w-0 w-44 shrink-0">
          <p className="truncate text-[14px] font-bold">{initial.cabinet.nom}</p>
          <p className={`truncate text-[11px] font-semibold ${statut.cls}`}>{statut.t}</p>
        </div>
        <div className="flex flex-1 justify-center">
          <div className="flex rounded-full bg-zinc-100 p-1">
            {([["textes", "Textes & photos"], ["design", "Style & sections"]] as [Onglet, string][]).map(([id, l]) => (
              <button key={id} type="button" onClick={() => setOnglet(id)}
                className={`rounded-full px-4 py-1.5 text-[13px] font-semibold ${onglet === id ? "bg-white text-zinc-950 shadow-sm" : "text-zinc-500 hover:text-zinc-800"}`}>{l}</button>
            ))}
          </div>
        </div>
        {(
          <div className="flex rounded-full border border-zinc-200 p-1">
            {(["ordi", "mobile"] as const).map((x) => (
              <button key={x} type="button" onClick={() => setEcran(x)}
                className={`rounded-full px-3 py-1 text-[12px] font-semibold ${ecran === x ? "bg-zinc-950 text-white" : "text-zinc-600"}`}>{x === "ordi" ? "Ordinateur" : "Mobile"}</button>
            ))}
          </div>
        )}
        <a href={liens.urlPublique} target="_blank" rel="noopener" className="shrink-0 rounded-full border border-zinc-200 px-4 py-2 text-[13px] font-bold hover:bg-zinc-50">Voir mon site →</a>
      </header>

      {(
        <div className="flex min-h-0 flex-1">
          {/* ── Scène : le site, cliquable ── */}
          <Scene d={rendu} ecran={ecran} zone={onglet === "textes" ? zone : null} onZone={choisirZone} />

          {/* ── Panneau latéral ── */}
          <aside className="w-[380px] shrink-0 overflow-y-auto border-l border-zinc-200 bg-white p-6">
            {onglet === "textes" ? (
              zone ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[16px] font-bold">{LIBELLES_ZONES[zone]}</h2>
                    <button type="button" onClick={() => setZone(null)} aria-label="Fermer" className="text-zinc-400 hover:text-zinc-700">✕</button>
                  </div>
                  <button type="button" onClick={() => setZone(null)} className="text-[12px] font-semibold text-indigo-600">← Toutes les sections</button>
                  {champsZone(zone)}
                </div>
              ) : (
                <div>
                  <h2 className="text-[16px] font-bold">Sections</h2>
                  <p className="mt-1 text-[12px] text-zinc-500">Cliquez sur une partie du site, ou choisissez-la ici.</p>
                  <ul className="mt-4 space-y-1">
                    {zones.map((z) => (
                      <li key={z}>
                        <button type="button" onClick={() => setZone(z)} className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-[13px] font-semibold hover:bg-zinc-50">
                          {LIBELLES_ZONES[z]}<span className="text-zinc-400">›</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-4 text-[11px] text-zinc-500">Pour ajouter ou masquer une section : onglet Style & sections.</p>
                </div>
              )
            ) : (
              <div className="space-y-7">
                <div>
                  <h2 className="text-[15px] font-bold">Modèle</h2>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {TEMPLATES.map((t) => (
                      <button key={t.id} type="button" onClick={() => maj({ template: t.id })}
                        className={`rounded-lg border px-2 py-2.5 text-[12px] font-semibold ${e.template === t.id ? "border-zinc-950 ring-1 ring-zinc-950" : "border-zinc-200 hover:border-zinc-300"}`}>{t.nom}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <h2 className="text-[15px] font-bold">Couleurs</h2>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {PALETTES.map((p) => (
                      <button key={p.id} type="button" onClick={() => maj({ palette: p.id })}
                        className={`rounded-lg border p-1.5 text-left ${e.palette === p.id ? "border-zinc-950 ring-1 ring-zinc-950" : "border-zinc-200 hover:border-zinc-300"}`}>
                        <span className="flex h-5 overflow-hidden rounded">{[p.fond2, p.accent, p.sombre].map((x, i) => <span key={i} className="flex-1" style={{ background: x }} />)}</span>
                        <span className="mt-1 block truncate text-[11px] text-zinc-600">{p.nom}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <h2 className="text-[15px] font-bold">Sections</h2>
                  <ul className="mt-2">
                    {SECTIONS.map((s) => {
                      const bloque = s.formule === "rdv" && initial.formule === "contact";
                      const on = actif(s.id) && !bloque;
                      return (
                        <li key={s.id} className="flex items-center gap-3 py-2">
                          <span className={`min-w-0 flex-1 text-[13px] ${on ? "text-zinc-900" : "text-zinc-400"}`}>{s.label}</span>
                          {bloque && <span className="text-[11px] font-semibold text-violet-700">Offre {PRIX.siteRdv} €</span>}
                          <Interrupteur on={on} disabled={bloque}
                            onClick={() => maj({ sections: actif(s.id) ? e.sections.filter((x) => x !== s.id) : [...e.sections, s.id] })} />
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

/* Le site à la taille d'un écran (ordinateur 1280 px ou mobile 390 px), réduit pour tenir dans la scène.
   Les clics ne suivent aucun lien : ils sélectionnent la section touchée. */
function Scene({ d, ecran, zone, onZone }: { d: SiteRendu; ecran: "ordi" | "mobile"; zone: Zone | null; onZone: (z: Zone) => void }) {
  const cadre = useRef<HTMLDivElement>(null);
  const contenu = useRef<HTMLDivElement>(null);
  const [dim, setDim] = useState({ dispo: 0, haut: 0 });
  const largeur = ecran === "ordi" ? 1280 : 390;

  useEffect(() => {
    const ro = new ResizeObserver(() => setDim({ dispo: (cadre.current?.clientWidth ?? 0) - 64, haut: contenu.current?.scrollHeight ?? 0 }));
    if (cadre.current) ro.observe(cadre.current);
    if (contenu.current) ro.observe(contenu.current);
    return () => ro.disconnect();
  }, [ecran]);
  const echelle = dim.dispo > 0 ? Math.min(1, dim.dispo / largeur) : 0.5;

  // Section choisie : contour + étiquette (attributs posés à la main, React ne les gère pas).
  useEffect(() => {
    const racine = contenu.current;
    if (!racine) return;
    racine.querySelectorAll("[data-actif]").forEach((el) => { el.removeAttribute("data-actif"); el.removeAttribute("data-libelle"); });
    if (!zone) return;
    const el = racine.querySelector(`[data-zone="${zone}"], section#${zone}`);
    if (el) { el.setAttribute("data-actif", ""); el.setAttribute("data-libelle", LIBELLES_ZONES[zone]); }
  });
  // Choisie depuis le panneau : on l'amène à l'écran.
  useEffect(() => {
    if (!zone) return;
    contenu.current?.querySelector(`[data-zone="${zone}"], section#${zone}`)?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [zone]);

  function clic(ev: React.MouseEvent) {
    // Ni lien suivi, ni bouton du site déclenché (prise de rdv, formulaire…) : le clic sert à choisir la section.
    ev.preventDefault();
    ev.stopPropagation();
    const el = (ev.target as HTMLElement).closest("[data-zone], section[id]") as HTMLElement | null;
    const z = (el?.dataset.zone || el?.id) as Zone | undefined;
    if (z && z in LIBELLES_ZONES) onZone(z);
  }

  return (
    <div ref={cadre} className="edition min-w-0 flex-1 overflow-y-auto overflow-x-hidden p-8">
      <style>{`
        .edition [data-zone], .edition section[id] { cursor: pointer; }
        .edition [data-zone]:hover, .edition section[id]:hover { outline: 2px dashed #a5b4fc; outline-offset: -2px; }
        .edition [data-actif] { position: relative; outline: 3px solid #4f46e5 !important; outline-offset: -3px; }
        .edition [data-actif]::before { content: "✎ " attr(data-libelle); position: absolute; top: 14px; left: 14px; z-index: 40;
          background: #4f46e5; color: #fff; font: 600 15px/1 system-ui, sans-serif; padding: 7px 11px; border-radius: 7px; }
      `}</style>
      <div className="mx-auto overflow-hidden rounded-[14px] bg-white shadow-xl ring-1 ring-black/5" style={{ width: largeur * echelle, height: dim.haut * echelle || undefined }}>
        <div ref={contenu} onClickCapture={clic} onSubmitCapture={(ev) => ev.preventDefault()}
          style={{ width: largeur, transform: `scale(${echelle})`, transformOrigin: "top left" }}>
          <SiteRenderer d={d} />
        </div>
      </div>
    </div>
  );
}

/* Lien de la fiche Google du cabinet / de l'étude : enregistré à part (pas d'enregistrement automatique),
   car il déclenche la récupération de la note et des avis auprès de Google. */
function FicheGoogle({ initiale, onTrouvee }: { initiale: string | null; onTrouvee: (a: { note: number | null; nb: number | null; url: string }) => void }) {
  const [url, setUrl] = useState(initiale ?? "");
  const [etat, setEtat] = useState<{ t: "" | "envoi" | "ok" | "erreur"; msg?: string }>({ t: "" });
  async function enregistrer() {
    setEtat({ t: "envoi" });
    const r = await fetch("/api/site/fiche-google", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) }).catch(() => null);
    const j = (await r?.json().catch(() => ({}))) as { ok?: boolean; note?: number; total?: number; error?: string };
    if (!r?.ok || !j.ok) { setEtat({ t: "erreur", msg: j.error || "Enregistrement impossible, réessayez." }); return; }
    onTrouvee({ note: j.note ?? null, nb: j.total ?? null, url });
    setEtat({ t: "ok", msg: `Fiche trouvée${j.note ? ` · ${String(j.note).replace(".", ",")}★` : ""}${j.total ? ` · ${j.total} avis` : ""}. Les avis s'affichent sur votre site.` });
  }
  return (
    <div>
      <label className="mb-1 block text-[12px] font-semibold text-zinc-600">Lien de votre fiche Google</label>
      <div className="flex gap-2">
        <input className={champCls} value={url} placeholder="https://maps.app.goo.gl/…" onChange={(ev) => { setUrl(ev.target.value); setEtat({ t: "" }); }} />
        <button type="button" onClick={enregistrer} disabled={!url.trim() || etat.t === "envoi" || url === initiale}
          className="shrink-0 rounded-full bg-zinc-900 px-3 py-1.5 text-[12px] font-bold text-white disabled:opacity-40">
          {etat.t === "envoi" ? "…" : "Enregistrer"}
        </button>
      </div>
      <p className={`mt-1 text-[11px] ${etat.t === "erreur" ? "text-red-600" : etat.t === "ok" ? "text-emerald-700" : "text-zinc-500"}`}>
        {etat.msg ?? "Sur Google Maps, ouvrez votre fiche, « Partager », puis copiez le lien."}
      </p>
    </div>
  );
}
