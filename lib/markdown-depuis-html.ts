/* Conversion inverse de markdownVersHtml (lib/markdown.ts), côté navigateur : le HTML de l'éditeur d'article
   redevient le markdown simple stocké en base (## / ### titres, listes « - » et « 1. », > citations,
   **gras**, *italique*, [lien](https://…), paragraphes). Tout le reste est réduit à du texte. */

function enLigne(n: Node): string {
  if (n.nodeType === Node.TEXT_NODE) return (n.textContent ?? "").replace(/\s+/g, " ");
  if (!(n instanceof HTMLElement)) return "";
  const dedans = Array.from(n.childNodes).map(enLigne).join("");
  // Les espaces en bordure restent hors des marques (« **mot** » et non « **mot ** »).
  const marque = (m: string) => {
    const t = dedans.trim();
    if (!t) return dedans;
    const avant = dedans.match(/^\s*/)?.[0] ?? "", apres = dedans.match(/\s*$/)?.[0] ?? "";
    return `${avant}${m}${t}${m}${apres}`;
  };
  switch (n.tagName) {
    case "STRONG": case "B": return marque("**");
    case "EM": case "I": return marque("*");
    case "BR": return " ";
    case "A": {
      const href = n.getAttribute("href") ?? "";
      return /^https?:\/\//.test(href) && dedans.trim() ? `[${dedans.trim()}](${href})` : dedans;
    }
    default: return dedans;
  }
}

const texte = (el: Element) => enLigne(el).replace(/\s+/g, " ").trim();

function bloc(el: Element, out: string[]) {
  switch (el.tagName) {
    case "H1": case "H2": { const t = texte(el); if (t) out.push(`## ${t}`); return; }
    case "H3": case "H4": case "H5": case "H6": { const t = texte(el); if (t) out.push(`### ${t}`); return; }
    case "UL": case "OL": {
      const lignes: string[] = [];
      let i = 1;
      const parcourir = (liste: Element) => {
        for (const li of Array.from(liste.children)) {
          if (li.tagName !== "LI") continue;
          // Texte de l'élément sans ses sous-listes, qui sont aplaties à la suite.
          const copie = li.cloneNode(true) as Element;
          copie.querySelectorAll("ul, ol").forEach((s) => s.remove());
          const t = texte(copie);
          if (t) lignes.push(el.tagName === "OL" ? `${i++}. ${t}` : `- ${t}`);
          li.querySelectorAll(":scope > ul, :scope > ol").forEach(parcourir);
        }
      };
      parcourir(el);
      if (lignes.length) out.push(lignes.join("\n"));
      return;
    }
    case "BLOCKQUOTE": {
      const paras = Array.from(el.children).length ? Array.from(el.children).map(texte) : [texte(el)];
      const t = paras.filter(Boolean).join(" ");
      if (t) out.push(`> ${t}`);
      return;
    }
    default: { const t = texte(el); if (t) out.push(t); }
  }
}

export function htmlVersMarkdown(html: string): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const out: string[] = [];
  for (const el of Array.from(doc.body.children)) bloc(el, out);
  return out.join("\n\n");
}
