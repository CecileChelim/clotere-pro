"use client";

import { useState } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { markdownVersHtml } from "@/lib/markdown";
import { htmlVersMarkdown } from "@/lib/markdown-depuis-html";

/* Éditeur d'article « comme dans un traitement de texte » : le client ne voit jamais le markdown.
   Entrée et sortie en markdown simple (celui de lib/markdown.ts), mise en forme limitée à ce que le site affiche :
   intertitres, gras, italique, listes, citation, liens. */

const PROSE =
  "min-h-[420px] text-[16px] leading-[1.75] text-gray-800 outline-none " +
  "[&_h2]:mt-8 [&_h2]:mb-3 [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-gray-950 " +
  "[&_h3]:mt-6 [&_h3]:mb-2 [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:text-gray-950 [&_p]:my-3 " +
  "[&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1 [&_li_p]:my-0 " +
  "[&_blockquote]:my-4 [&_blockquote]:border-l-4 [&_blockquote]:border-gray-200 [&_blockquote]:pl-4 [&_blockquote]:italic " +
  "[&_strong]:font-semibold [&_strong]:text-gray-950 [&_a]:text-indigo-600 [&_a]:underline [&_a]:underline-offset-2";

function Bouton({ actif, titre, onClick, children, desactive }: { actif?: boolean; titre: string; onClick: () => void; children: React.ReactNode; desactive?: boolean }) {
  return (
    <button type="button" title={titre} aria-label={titre} aria-pressed={actif} disabled={desactive}
      onMouseDown={(e) => e.preventDefault()} onClick={onClick}
      className={`flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-[13px] font-semibold transition disabled:opacity-30 ${actif ? "bg-gray-950 text-white" : "text-gray-700 hover:bg-gray-100"}`}>
      {children}
    </button>
  );
}

const Separateur = () => <span className="mx-1 h-5 w-px bg-gray-200" />;

function Barre({ editor }: { editor: Editor }) {
  const e = useEditorState({
    editor,
    selector: ({ editor: ed }) => ({
      h2: ed.isActive("heading", { level: 2 }), h3: ed.isActive("heading", { level: 3 }),
      gras: ed.isActive("bold"), italique: ed.isActive("italic"),
      puces: ed.isActive("bulletList"), numeros: ed.isActive("orderedList"), citation: ed.isActive("blockquote"),
      lien: ed.isActive("link"), annuler: ed.can().undo(), retablir: ed.can().redo(),
    }),
  });
  const c = () => editor.chain().focus();

  const lien = () => {
    if (e.lien) { c().extendMarkRange("link").unsetLink().run(); return; }
    const saisie = window.prompt("Adresse du lien (https://…)");
    if (!saisie) return;
    const href = /^https?:\/\//i.test(saisie.trim()) ? saisie.trim() : `https://${saisie.trim()}`;
    if (editor.state.selection.empty) c().insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] }).run();
    else c().extendMarkRange("link").setLink({ href }).run();
  };

  return (
    <div className="sticky top-0 z-10 flex flex-wrap items-center gap-0.5 rounded-t-xl border-b border-gray-200 bg-white/95 px-2 py-1.5 backdrop-blur">
      <Bouton titre="Texte normal" actif={!e.h2 && !e.h3 && !e.citation} onClick={() => c().setParagraph().run()}>Texte</Bouton>
      <Bouton titre="Intertitre" actif={e.h2} onClick={() => c().toggleHeading({ level: 2 }).run()}>Titre</Bouton>
      <Bouton titre="Sous-titre" actif={e.h3} onClick={() => c().toggleHeading({ level: 3 }).run()}>Sous-titre</Bouton>
      <Separateur />
      <Bouton titre="Gras (Ctrl+B)" actif={e.gras} onClick={() => c().toggleBold().run()}><b>G</b></Bouton>
      <Bouton titre="Italique (Ctrl+I)" actif={e.italique} onClick={() => c().toggleItalic().run()}><i>I</i></Bouton>
      <Bouton titre={e.lien ? "Retirer le lien" : "Ajouter un lien"} actif={e.lien} onClick={lien}>Lien</Bouton>
      <Separateur />
      <Bouton titre="Liste à puces" actif={e.puces} onClick={() => c().toggleBulletList().run()}>• Liste</Bouton>
      <Bouton titre="Liste numérotée" actif={e.numeros} onClick={() => c().toggleOrderedList().run()}>1. Liste</Bouton>
      <Bouton titre="Citation" actif={e.citation} onClick={() => c().toggleBlockquote().run()}>❝ Citation</Bouton>
      <Separateur />
      <Bouton titre="Annuler (Ctrl+Z)" desactive={!e.annuler} onClick={() => c().undo().run()}>↶</Bouton>
      <Bouton titre="Rétablir (Ctrl+Maj+Z)" desactive={!e.retablir} onClick={() => c().redo().run()}>↷</Bouton>
    </div>
  );
}

export function EditeurArticle({ valeur, onChange }: { valeur: string; onChange: (markdown: string) => void }) {
  const [initial] = useState(() => markdownVersHtml(valeur));
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        code: false, codeBlock: false, strike: false, underline: false, horizontalRule: false,
        link: { openOnClick: false, autolink: true, defaultProtocol: "https", protocols: ["https", "http"] },
      }),
    ],
    content: initial,
    editorProps: { attributes: { class: `${PROSE} px-6 py-5 sm:px-8` } },
    onUpdate: ({ editor: ed }) => onChange(htmlVersMarkdown(ed.getHTML())),
  });

  if (!editor) return <div className="h-[480px] animate-pulse rounded-xl bg-gray-50" />;
  return (
    <div className="rounded-xl border border-gray-200 bg-white focus-within:border-gray-400">
      <Barre editor={editor} />
      <EditorContent editor={editor} />
    </div>
  );
}
