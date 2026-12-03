"use client";

import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/* Champs de l'éditeur de site (panneau de droite). */

export const champCls = "w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-[13px] text-zinc-950 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";
export const labCls = "mb-1 block text-[12px] font-semibold text-zinc-600";

export function Champ({ l, v, on, long = false, aide }: { l: string; v: string; on: (v: string) => void; long?: boolean; aide?: React.ReactNode }) {
  return (
    <div>
      <label className={labCls}>{l}</label>
      {long ? <textarea rows={3} className={champCls} value={v} onChange={(ev) => on(ev.target.value)} /> : <input className={champCls} value={v} onChange={(ev) => on(ev.target.value)} />}
      {aide && <p className="mt-1 text-[11px] text-zinc-500">{aide}</p>}
    </div>
  );
}

export function Liste<T>({ items, on, rendu, vide, max, libelleAjout }: { items: T[]; on: (x: T[]) => void; rendu: (x: T, set: (v: T) => void) => React.ReactNode; vide: T; max: number; libelleAjout: string }) {
  return (
    <div className="space-y-2.5">
      {items.map((x, i) => (
        <div key={i} className="space-y-2 rounded-lg bg-zinc-50 p-3 ring-1 ring-zinc-200">
          {rendu(x, (v) => on(items.map((y, j) => (j === i ? v : y))))}
          <div className="flex justify-end gap-3 text-[11px] font-semibold text-zinc-500">
            {i > 0 && <button type="button" onClick={() => { const n = [...items]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; on(n); }} className="hover:text-zinc-950">↑ Monter</button>}
            <button type="button" onClick={() => on(items.filter((_, j) => j !== i))} className="hover:text-red-600">Supprimer</button>
          </div>
        </div>
      ))}
      {items.length < max && (
        <button type="button" onClick={() => on([...items, vide])} className="w-full rounded-lg border border-dashed border-zinc-300 px-3 py-2 text-[12px] font-bold text-indigo-600 hover:border-indigo-300">
          + {libelleAjout}
        </button>
      )}
    </div>
  );
}

/** Photo envoyée dans le stockage « sites » de Supabase. */
export function Photo({ l, v, on, userId, enfants }: { l: string; v: string | null; on: (v: string | null) => void; userId: string; enfants?: React.ReactNode }) {
  const ref = useRef<HTMLInputElement>(null);
  const [etat, setEtat] = useState<"" | "envoi" | "erreur">("");
  async function choisir(ev: React.ChangeEvent<HTMLInputElement>) {
    const f = ev.target.files?.[0];
    if (!f) return;
    if (!f.type.startsWith("image/") || f.size > 6 * 1024 * 1024) { setEtat("erreur"); return; }
    setEtat("envoi");
    const supabase = createClient();
    const chemin = `${userId}/${Date.now()}.${f.name.split(".").pop() ?? "jpg"}`;
    const { error } = await supabase.storage.from("sites").upload(chemin, f, { upsert: false, contentType: f.type });
    if (error) { setEtat("erreur"); return; }
    on(supabase.storage.from("sites").getPublicUrl(chemin).data.publicUrl);
    setEtat("");
  }
  return (
    <div>
      <p className={labCls}>{l}</p>
      <div className="flex flex-wrap items-center gap-2">
        <div className="h-10 w-14 shrink-0 overflow-hidden rounded-lg bg-zinc-100 ring-1 ring-zinc-200">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {v && <img src={v} alt="" className="h-full w-full object-cover" />}
        </div>
        <button type="button" onClick={() => ref.current?.click()} className="rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-[12px] font-bold text-zinc-900 hover:bg-zinc-50">
          {etat === "envoi" ? "Envoi…" : v ? "Remplacer" : "Ajouter une photo"}
        </button>
        {enfants}
        {v && <button type="button" onClick={() => on(null)} className="text-[12px] font-semibold text-zinc-500 hover:text-red-600">Retirer</button>}
        <input ref={ref} type="file" accept="image/*" className="hidden" onChange={choisir} />
      </div>
      {etat === "erreur" && <p className="mt-1 text-[11px] text-red-600">Image refusée (6 Mo maximum) ou envoi impossible.</p>}
    </div>
  );
}

export function Interrupteur({ on, onClick, disabled }: { on: boolean; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={on}
      className={`flex h-5 w-[34px] shrink-0 items-center rounded-full p-0.5 transition disabled:opacity-40 ${on ? "justify-end bg-indigo-600" : "justify-start bg-zinc-300"}`}>
      <span className="size-4 rounded-full bg-white" />
    </button>
  );
}
