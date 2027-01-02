import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, mergeSettings } from "@/lib/settings";
import { blockKey, homeBlock, moveBlock, toColumns } from "@/lib/homeBlocks";
import { buildTheme } from "@/lib/theme";

describe("mergeSettings", () => {
  it("applique les valeurs permises et garde le reste", () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, {
      general: { accent: "violet" },
      calendar: { step: 15 },
    });
    expect(merged.general).toEqual({ ...DEFAULT_SETTINGS.general, accent: "violet" });
    expect(merged.calendar.step).toBe(15);
    expect(merged.mail).toEqual(DEFAULT_SETTINGS.mail);
  });

  it("ignore les valeurs inconnues, sans planter", () => {
    const patch = {
      general: { accent: "url(x)", background: 3, inconnu: true },
      mail: { imageSenders: "a@x.fr", plainText: "oui" },
      calendar: { dayStart: 40 },
      autre: { a: 1 },
    };
    expect(mergeSettings(DEFAULT_SETTINGS, patch)).toEqual(DEFAULT_SETTINGS);
    for (const empty of [null, undefined, "texte", { general: null }]) {
      expect(mergeSettings(DEFAULT_SETTINGS, empty)).toEqual(DEFAULT_SETTINGS);
    }
  });

  it("nettoie les listes", () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, {
      mail: { imageSenders: ["a@x.fr", "a@x.fr", 4, ""], quoteOriginal: false },
      calendar: { workDays: [5, 1, 9, 1] },
    });
    expect(merged.mail.imageSenders).toEqual(["a@x.fr"]);
    expect(merged.mail.quoteOriginal).toBe(false);
    expect(merged.calendar.workDays).toEqual([1, 5]);
  });

  it("permet de vider une liste", () => {
    const base = mergeSettings(DEFAULT_SETTINGS, { mail: { imageSenders: ["a@x.fr"] } });
    expect(mergeSettings(base, { mail: { imageSenders: [] } }).mail.imageSenders).toEqual([]);
  });
});

describe("blocs d'accueil", () => {
  const [unread, today, tasks] = [homeBlock("unread"), homeBlock("today"), homeBlock("tasks")];
  const all = homeBlock("inbox");
  const compta = homeBlock("inbox", "a2", "Compta");

  it("garde l'ordre choisi, sans doublon ni inconnu", () => {
    const blocks = (homeBlocks: unknown) =>
      mergeSettings(DEFAULT_SETTINGS, { general: { homeBlocks } }).general.homeBlocks;
    expect(blocks([tasks, unread, tasks, { type: "intrus" }, null, 4])).toEqual([tasks, unread]);
    expect(blocks([])).toEqual([]);
    expect(blocks("tasks")).toEqual(DEFAULT_SETTINGS.general.homeBlocks);
  });
  it("accepte une boîte de réception par compte, et nettoie les champs", () => {
    const blocks = (homeBlocks: unknown) =>
      mergeSettings(DEFAULT_SETTINGS, { general: { homeBlocks } }).general.homeBlocks;
    expect(blocks([all, compta, { ...compta, name: "Encore" }])).toEqual([all, compta]);
    expect(blocks([{ type: "today", accountId: "a2", name: 3, hidden: "oui" }])).toEqual([today]);
    expect(blocks([{ ...tasks, hidden: true }])[0].hidden).toBe(true);
  });
  it("équilibre les deux colonnes", () => {
    expect(toColumns([unread, today, tasks, compta])).toEqual([[unread], [today, tasks, compta]]);
    expect(toColumns([all, compta])).toEqual([[all], [compta]]);
  });
  it("échange deux voisins visibles et s'arrête au bord", () => {
    const masked = { ...today, hidden: true };
    expect(moveBlock([unread, masked, tasks], blockKey(tasks), -1)).toEqual([tasks, masked, unread]);
    expect(moveBlock([unread, tasks], blockKey(tasks), 1)).toEqual([unread, tasks]);
  });
});

describe("buildTheme", () => {
  const general = DEFAULT_SETTINGS.general;
  it("passe en textes clairs sur un fond sombre", () => {
    expect(buildTheme(general, null).dark).toBe(false);
    expect(buildTheme({ ...general, background: "nuit" }, null).dark).toBe(true);
  });
  it("revient au gris si l'image n'est pas sur cet appareil", () => {
    const theme = buildTheme({ ...general, background: "image" }, null);
    expect(theme.vars["--bg-image"]).toBe("none");
    expect(theme.vars["--bg"]).toBe("#E9EBEE");
  });
  it("garde l'application claire sur une image sombre", () => {
    const image = { url: "blob:photo", dark: true };
    const theme = buildTheme({ ...general, background: "image" }, image);
    expect(theme.dark).toBe(false);
    expect(theme.vars["--s"]).toBe("#FFFFFF");
    expect(theme.vars["--on-bg"]).toBe("#FFFFFF");
  });
});
