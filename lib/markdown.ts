/** Markdown simple et sûr pour les articles : ## et ### titres, listes « - », **gras**, *italique*, paragraphes. */
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const inline = (s: string) =>
  esc(s)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");

/** Markdown simple : ## et ### titres, listes « - » et « 1. », > citations, **gras**, *italique*, [lien](https://…), paragraphes. */
export function markdownVersHtml(md: string): string {
  const out: string[] = [];
  let liste: string[] = [];
  let typeListe: "ul" | "ol" = "ul";
  let para: string[] = [];
  let citation: string[] = [];
  const fermerPara = () => { if (para.length) { out.push(`<p>${inline(para.join(" "))}</p>`); para = []; } };
  const fermerListe = () => { if (liste.length) { out.push(`<${typeListe}>${liste.map((l) => `<li>${inline(l)}</li>`).join("")}</${typeListe}>`); liste = []; } };
  const fermerCitation = () => { if (citation.length) { out.push(`<blockquote><p>${inline(citation.join(" "))}</p></blockquote>`); citation = []; } };
  const flush = () => { fermerPara(); fermerListe(); fermerCitation(); };
  for (const brut of md.replace(/\r/g, "").split("\n")) {
    const l = brut.trim();
    if (!l) { flush(); continue; }
    if (l.startsWith("### ")) { flush(); out.push(`<h3>${inline(l.slice(4))}</h3>`); continue; }
    if (l.startsWith("## ")) { flush(); out.push(`<h2>${inline(l.slice(3))}</h2>`); continue; }
    if (l.startsWith("# ")) { flush(); out.push(`<h2>${inline(l.slice(2))}</h2>`); continue; }
    if (l.startsWith("> ")) { fermerPara(); fermerListe(); citation.push(l.slice(2)); continue; }
    const puce = /^[-*] (.*)$/.exec(l), num = /^\d+[.)] (.*)$/.exec(l);
    if (puce || num) {
      fermerPara(); fermerCitation();
      const t = puce ? "ul" : "ol";
      if (liste.length && t !== typeListe) fermerListe();
      typeListe = t; liste.push((puce ?? num)![1]); continue;
    }
    fermerListe(); fermerCitation();
    para.push(l);
  }
  flush();
  return out.join("\n");
}

export const nbMots = (md: string) => md.replace(/[#*\-]/g, " ").split(/\s+/).filter(Boolean).length;
