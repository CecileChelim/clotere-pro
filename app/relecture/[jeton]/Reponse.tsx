"use client";

import { useActionState, useState } from "react";
import { demanderModification, valider, type EtatRelecture } from "./actions";

export function Reponse({ jeton, auto }: { jeton: string; auto: string | null }) {
  const [etatV, actionV, enCoursV] = useActionState<EtatRelecture, FormData>(valider, null);
  const [etatM, actionM, enCoursM] = useActionState<EtatRelecture, FormData>(demanderModification, null);
  const [modif, setModif] = useState(false);
  const fini = (etatV?.ok || etatM?.ok) ? (etatV?.ok ? etatV : etatM) : null;

  if (fini) return <p className="rounded-xl bg-emerald-50 px-5 py-4 text-[15px] font-semibold text-emerald-800">{fini.message}</p>;

  return (
    <div className="space-y-4">
      {auto && <p className="text-sm text-zinc-500">Sans retour de votre part, l&apos;article sera publié automatiquement le {auto}.</p>}
      {!modif ? (
        <div className="flex flex-wrap gap-3">
          <form action={actionV}>
            <input type="hidden" name="jeton" value={jeton} />
            <button disabled={enCoursV} className="rounded-full bg-indigo-600 px-6 py-3 text-[15px] font-bold text-white hover:bg-indigo-700 disabled:opacity-50">
              {enCoursV ? "Publication…" : "Je valide l'article"}
            </button>
          </form>
          <button type="button" onClick={() => setModif(true)} className="rounded-full border border-zinc-300 bg-white px-6 py-3 text-[15px] font-bold text-zinc-900 hover:bg-zinc-50">
            Demander une modification
          </button>
        </div>
      ) : (
        <form action={actionM} className="space-y-3">
          <input type="hidden" name="jeton" value={jeton} />
          <label className="block text-sm font-semibold text-zinc-700">Que souhaitez-vous modifier ?</label>
          <textarea name="commentaire" rows={5} required className="w-full rounded-xl border border-zinc-300 p-3 text-[15px] outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" />
          <div className="flex gap-3">
            <button disabled={enCoursM} className="rounded-full bg-zinc-900 px-6 py-3 text-[15px] font-bold text-white disabled:opacity-50">{enCoursM ? "Envoi…" : "Envoyer ma demande"}</button>
            <button type="button" onClick={() => setModif(false)} className="text-sm font-semibold text-zinc-500">Annuler</button>
          </div>
        </form>
      )}
      {(etatV && !etatV.ok) && <p className="text-sm text-red-600">{etatV.message}</p>}
      {(etatM && !etatM.ok) && <p className="text-sm text-red-600">{etatM.message}</p>}
    </div>
  );
}
