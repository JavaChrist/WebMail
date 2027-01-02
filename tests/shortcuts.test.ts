import { describe, expect, it } from "vitest";
import {
  isPrefix,
  keyLabels,
  keysOf,
  matchShortcut,
  pressToken,
  SHORTCUT_GROUPS,
} from "@/lib/shortcuts";

const press = (key: string, held: string[] = []) =>
  pressToken({
    key,
    ctrlKey: held.includes("ctrl"),
    metaKey: held.includes("meta"),
    altKey: held.includes("alt"),
    shiftKey: held.includes("shift"),
    getModifierState: (k) => k === "AltGraph" && held.includes("altgr"),
  });

describe("raccourcis clavier", () => {
  it("lit le caractère, quel que soit le clavier", () => {
    expect(press("?", ["shift"])).toBe("?");
    expect(press("/", ["shift"])).toBe("/");
    expect(press("#", ["altgr", "ctrl", "alt"])).toBe("#");
    expect(press("R", ["shift"])).toBe("shift+r");
    expect(press("R")).toBe("r");
    expect(press("m", ["ctrl", "alt"])).toBe("ctrl+alt+m");
    expect(press("Enter", ["meta"])).toBe("ctrl+enter");
    expect(press("Delete")).toBe("delete");
  });

  it("suit le profil choisi", () => {
    expect(matchShortcut("ionos", "a")).toEqual(["mailArchive"]);
    expect(matchShortcut("gmail", "e")).toEqual(["mailArchive"]);
    expect(matchShortcut("gmail", "a")).toEqual(["mailReplyAll", "calendarList"]);
    expect(matchShortcut("outlook", "i", "g")).toEqual(["mailInbox"]);
    expect(matchShortcut("ionos", "i")).toEqual(["mailRead"]);
    expect(matchShortcut("none", "a")).toEqual([]);
  });

  it("ne donne jamais deux actions à une touche dans une même page", () => {
    for (const profile of ["ionos", "gmail", "outlook"] as const) {
      const [everywhere, ...pages] = SHORTCUT_GROUPS;
      for (const page of pages.slice(0, 2)) {
        const keys = [...everywhere.items, ...page.items].map((i) => keysOf(i.keys, profile));
        expect(new Set(keys).size).toBe(keys.length);
        expect(keys.filter(isPrefix)).toEqual([]);
      }
    }
  });

  it("écrit les touches en français", () => {
    expect(keyLabels("g i")).toEqual([["G"], ["I"]]);
    expect(keyLabels("shift+r")).toEqual([["Maj", "R"]]);
  });
});
