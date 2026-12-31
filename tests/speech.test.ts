import { describe, expect, it } from "vitest";
import { joinDictation, spokenPunctuation } from "@/lib/mail/dictation";
import {
  guessLanguage,
  pickVoice,
  speakableText,
  speechChunks,
  voiceLabel,
} from "@/lib/mail/speech";

const voice = (name: string, lang: string, localService = true) => ({
  name, lang, localService, voiceURI: name, default: false,
});

describe("lecture à voix haute", () => {
  it("reconnaît la langue du message", () => {
    expect(guessLanguage("Bonjour, voici le devis pour votre vitrine.")).toBe("fr-FR");
    expect(guessLanguage("Hello, please find the quote for your shop.")).toBe("en-US");
    expect(guessLanguage("Hallo, wir danken Ihnen für die Bestellung und die Zahlung.")).toBe("de-DE");
    expect(guessLanguage("12345")).toBe("fr-FR");
  });

  it("retire repères et adresses web", () => {
    expect(speakableText("Bonjour,<x1/>voir <g2>le&amp;la</g2> https://ex.fr/a?b=1 merci")).toBe(
      "Bonjour, voir le&la merci"
    );
  });

  it("coupe les longs textes sans rien perdre", () => {
    const text = "Une phrase courte. Une autre, avec une virgule, plus longue que la limite. " + "x".repeat(70);
    const chunks = speechChunks(text, 40);
    expect(chunks[0]).toBe("Une phrase courte.");
    expect(chunks.every((c) => c.length > 0 && c.length <= 41)).toBe(true);
    expect(chunks.join("").replace(/\s/g, "")).toBe(text.replace(/\s/g, ""));
    expect(speechChunks("  ")).toEqual([]);
  });

  it("ne prend une voix en ligne que si elle est choisie", () => {
    const list = [voice("Google français", "fr-FR", false), voice("Thomas", "fr_FR"), voice("Sam", "en-GB")];
    expect(pickVoice(list, "fr-FR", "")?.name).toBe("Thomas");
    expect(pickVoice(list, "fr-FR", "Google français")?.name).toBe("Google français");
    expect(pickVoice(list, "en-US", "Google français")?.name).toBe("Sam");
    expect(pickVoice(list, "de-DE", "")).toBeUndefined();
  });

  it("donne un nom lisible aux voix", () => {
    expect(voiceLabel(voice("Microsoft Denise Online (Natural) - French (France)", "fr-FR", false))).toBe(
      "Denise (en ligne)"
    );
    expect(voiceLabel(voice("Amélie", "fr-CA"))).toBe("Amélie (Canada)");
  });
});

describe("dictée", () => {
  const say = (t: string) => spokenPunctuation(t, "fr-FR");

  it("transforme la ponctuation dite", () => {
    expect(say("bonjour virgule merci point d'interrogation")).toBe("bonjour, merci ?");
    expect(say("à demain point à la ligne cordialement")).toBe("à demain.\ncordialement");
    expect(say("voici la liste deux points un nouveau paragraphe deux")).toBe(
      "voici la liste : un\n\ndeux"
    );
    expect(say(" c'est fini point")).toBe("c'est fini.");
  });

  it("laisse les mots ordinaires", () => {
    expect(say("un point de vue")).toBe("un point de vue");
    expect(spokenPunctuation("the point ", "en-US")).toBe("the point");
  });

  it("raccorde au texte déjà écrit", () => {
    expect(joinDictation("", "bonjour")).toBe("Bonjour");
    expect(joinDictation("Bonjour", "lina")).toBe(" lina");
    expect(joinDictation("Bonjour.", "à demain")).toBe(" À demain");
    expect(joinDictation("Bonjour", ", merci")).toBe(", merci");
    expect(joinDictation("Bonjour ", "lina.\nà demain")).toBe("lina.\nÀ demain");
  });
});
