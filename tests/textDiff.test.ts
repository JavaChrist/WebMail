import { describe, expect, it } from "vitest";
import { correctPassage, mergePieces, readable, shorten } from "@/lib/mail/textDiff";

describe("correctPassage", () => {
  it("montre chaque mot corrigé, et rien d'autre", () => {
    expect(correctPassage("Les chat dort, il faut confirmé.", "Les chats dorment, il faut confirmer.")).toEqual([
      "Les ",
      { before: "chat dort", after: "chats dorment" },
      ", il faut ",
      { before: "confirmé", after: "confirmer" },
      ".",
    ]);
  });
  it("garde les apostrophes et espaces de l'utilisateur", () => {
    const source = "J’ai fini\u00a0: c’est prêt";
    expect(correctPassage(source, "J'ai fini : c'est prêt")).toEqual([source]);
  });
  it("garde la mise en forme, que la correction soit acceptée ou refusée", () => {
    const source = "Un <g1>lien casser</g1> &amp; la<x2/>suite";
    const pieces = correctPassage(source, "Un <g1>lien cassé</g1> &amp; la<x2/>suite !")!;
    expect(mergePieces(pieces, () => true)).toBe(source);
    expect(mergePieces(pieces, () => false)).toBe("Un <g1>lien cassé</g1> &amp; la<x2/>suite !");
    expect(mergePieces(pieces, (i) => i === 1)).toBe("Un <g1>lien casser</g1> &amp; la<x2/>suite !");
    expect(readable(source)).toBe("Un lien casser & la suite");
  });
  it("refuse une réponse qui déplace ou perd un repère", () => {
    expect(correctPassage("a <g1>b</g1><x2/>", "a <x2/><g1>b</g1>")).toBeNull();
    expect(correctPassage("a <g1>b</g1>", "a b")).toBeNull();
  });
});

it("raccourcit le texte inchangé entre deux mots", () => {
  const text = "un deux trois quatre cinq six sept huit neuf dix onze douze";
  expect(shorten(text, true, false, 10)).toBe("… douze");
  expect(shorten(text, false, true, 10)).toBe("un deux …");
  expect(shorten("court", false, false, 10)).toBe("court");
});
