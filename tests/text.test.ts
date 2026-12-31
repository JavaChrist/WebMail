import { describe, expect, it } from "vitest";
import {
  htmlToPlainText,
  isPreviewable,
  isValidEmail,
  mentionsAttachment,
  parseAddressList,
  plainTextToHtml,
} from "@/lib/mail/text";

describe("texte", () => {
  it("échappe toujours le texte brut, même s'il contient des balises", () => {
    expect(plainTextToHtml('a <img src=x onerror="b">\nc')).toBe(
      "a &lt;img src=x onerror=&quot;b&quot;&gt;<br>c"
    );
  });

  it("convertit le HTML en texte sans styles ni double décodage", () => {
    expect(
      htmlToPlainText("<style>p{}</style><p>a&nbsp;b</p><p>1 &amp;lt; 2</p>")
    ).toBe("a b\n1 &lt; 2");
  });

  it("lit les adresses avec nom, virgule entre guillemets et point-virgule", () => {
    expect(
      parseAddressList('a@x.fr; "Dupont, Jean" <jean@y.fr>, Léa <lea@z.fr>,')
    ).toEqual([
      { email: "a@x.fr" },
      { email: "jean@y.fr", name: "Dupont, Jean" },
      { email: "lea@z.fr", name: "Léa" },
    ]);
  });

  it("valide les adresses", () => {
    expect(isValidEmail("a@x.fr")).toBe(true);
    expect(isValidEmail("a@x.fr\nBcc: b@y.fr")).toBe(false);
    expect(isValidEmail("Jean")).toBe(false);
  });

  it("n'affiche pas les formats capables d'exécuter un script", () => {
    expect(isPreviewable("image/png")).toBe(true);
    expect(isPreviewable("image/svg+xml")).toBe(false);
    expect(isPreviewable("text/html")).toBe(false);
  });

  it("repère une pièce jointe annoncée dans le texte", () => {
    expect(mentionsAttachment("Voici le devis en pièce jointe.")).toBe(true);
    expect(mentionsAttachment("Bonjour, à demain.")).toBe(false);
  });
});

describe("htmlToPlainText, texte saisi dans l'éditeur", () => {
  it("garde les retours à la ligne", () => {
    expect(htmlToPlainText("Bonjour<div>ligne 2</div><div><br></div><div>fin</div>")).toBe(
      "Bonjour\nligne 2\n\nfin"
    );
    expect(
      htmlToPlainText('Bonjour<br data-x="1"><br data-x="1"><div data-y="s"><p><b>Alex</b></p></div>')
    ).toBe("Bonjour\n\nAlex");
  });
});
