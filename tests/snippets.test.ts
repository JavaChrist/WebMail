import { describe, expect, it } from "vitest";
import { extractInlineImages } from "@/lib/mail/inlineImages";
import {
  migrateSignatures,
  privateImages,
  readDefaults,
  readSnippet,
  MAX_SNIPPET_CHARS,
} from "@/lib/mail/snippets";
import { DEFAULT_SETTINGS, mergeSettings, textStyle } from "@/lib/settings";

const account = (id: string, signature: string) => ({
  id,
  displayName: `Boîte ${id}`,
  signature,
  signatureData: null,
});

describe("signatures et modèles", () => {
  it("contrôle ce qui est reçu", () => {
    expect(readSnippet({ name: "  " })).toBe("Un nom est requis");
    expect(readSnippet(null)).toBe("Contenu invalide");
    expect(readSnippet({ name: "x", html: "a".repeat(MAX_SNIPPET_CHARS + 1) })).toMatch(
      /volumineux/
    );
    expect(readSnippet({ name: " Pro ", html: "<b>A</b>", position: "above", intrus: 1 })).toEqual({
      kind: "signature",
      name: "Pro",
      html: "<b>A</b>",
      position: "above",
      subject: "",
      data: null,
    });
    expect(readDefaults({ a: { compose: "s1", reply: 4 }, b: null })).toEqual({
      a: { compose: "s1", reply: "" },
      b: { compose: "", reply: "" },
    });
  });

  it("reprend les signatures rangées par boîte, sans doublon", () => {
    const { snippets, defaults } = migrateSignatures([
      account("1", "<b>Moi</b>"),
      account("2", "<b>Moi</b>"),
      account("3", " "),
    ]);
    expect(snippets.map((s) => s.id)).toEqual(["boite-1"]);
    expect(defaults).toEqual({
      1: { compose: "boite-1", reply: "boite-1" },
      2: { compose: "boite-1", reply: "boite-1" },
    });
  });

  it("repère les images que les destinataires ne verront pas", () => {
    const hidden = [
      "https://webmail.exemple.fr/appsuite/api/image/snippet/image?id=1&amp;uid=2",
      "/logo.png",
      "file:///C:/logo.png",
    ];
    const shown = ["https://exemple.fr/logo.png", "data:image/png;base64,AAAA"];
    const html = [...hidden, ...shown].map((s) => `<p><img alt="" src="${s}"></p>`).join("");
    expect(privateImages(html)).toHaveLength(hidden.length);
  });
});

describe("extractInlineImages", () => {
  it("joint une seule fois une image répétée et laisse les liens", () => {
    let n = 0;
    const { html, images } = extractInlineImages(
      '<img width="9" src="data:image/png;base64,QUJD"><img src="data:image/png;base64,QUJD"><img src="https://x.fr/a.png">',
      () => `c${++n}`
    );
    expect(html).toBe(
      '<img width="9" src="cid:c1"><img src="cid:c1"><img src="https://x.fr/a.png">'
    );
    expect(images).toHaveLength(1);
    expect(images[0]).toMatchObject({ contentType: "image/png", filename: "image-1.png" });
    expect(images[0].content.toString()).toBe("ABC");
  });
});

describe("style de texte", () => {
  it("ne produit que des valeurs permises", () => {
    const { mail } = mergeSettings(DEFAULT_SETTINGS, {
      mail: { fontFamily: "Georgia", fontSize: 16, fontColor: 'red;"' },
    });
    expect(textStyle(mail)).toBe("font-family:'Georgia',sans-serif;font-size:16px");
    expect(textStyle(DEFAULT_SETTINGS.mail)).toBe("");
  });
});
