import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { markdownVersHtml } from "@/lib/markdown";
import { limiteRelecture } from "@/lib/visibilite";
import { STYLE_ARTICLE } from "@/components/blog/CadreBlog";
import { Reponse } from "./Reponse";

/* Relecture d'un article SEO par le client, via le lien personnel reçu par e-mail (sans connexion). */

export const metadata: Metadata = { title: "Article à relire", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ jeton: string }> };

export default async function RelecturePage({ params }: Params) {
  const { jeton } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(jeton)) notFound();
  const db = createAdminClient();
  const { data: a } = await db.from("articles")
    .select("titre, contenu, meta_description, image_url, statut, pousse_le, url_publication, cabinet_id, airtable_notaire_id")
    .eq("relecture_jeton", jeton).maybeSingle();
  if (!a || a.statut === "brouillon") notFound();
  const { data: reg } = a.cabinet_id
    ? await db.from("cabinets").select("nom").eq("id", a.cabinet_id).maybeSingle()
    : await db.from("seo_reglages").select("nom").eq("airtable_notaire_id", a.airtable_notaire_id).maybeSingle();
  const client = reg as { nom: string | null } | null;
  const auto = limiteRelecture(a.pousse_le).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });

  const bandeau =
    a.statut === "publie" ? <>Cet article est publié{a.url_publication && <> : <a href={a.url_publication} className="underline">voir sur votre site</a></>}.</>
    : a.statut === "valide" || a.statut === "erreur" ? "Cet article est validé, il sera publié sur votre site très prochainement."
    : a.statut === "modifs_demandees" ? "Votre demande de modification a été transmise : nous vous renvoyons l'article corrigé."
    : null;

  return (
    <div className="min-h-screen bg-zinc-50 font-sans text-zinc-900">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-4">
          <p className="text-[15px] font-bold">Clotere</p>
          <p className="text-sm text-zinc-500">Article à relire{client?.nom ? ` · ${client.nom}` : ""}</p>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-6 py-10">
        <div className="mb-8 rounded-2xl border border-zinc-200 bg-white p-6">
          {bandeau ? <p className="text-[15px] font-semibold text-zinc-800">{bandeau}</p> : <Reponse jeton={jeton} auto={auto} />}
        </div>
        <article className="rounded-2xl border border-zinc-200 bg-white p-8">
          <h1 className="text-3xl font-semibold leading-tight tracking-tight">{a.titre}</h1>
          {a.meta_description && <p className="mt-3 text-[15px] text-zinc-500">{a.meta_description}</p>}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {a.image_url && <img src={a.image_url} alt="" className="mt-6 w-full rounded-xl object-cover" />}
          <div className={`mt-6 ${STYLE_ARTICLE}`} dangerouslySetInnerHTML={{ __html: markdownVersHtml(a.contenu) }} />
        </article>
      </main>
    </div>
  );
}
