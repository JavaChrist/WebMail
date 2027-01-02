import { afterEach, describe, expect, it, vi } from "vitest";
import { countsAsUnread, setBadge, unreadTotal } from "@/lib/badge";

describe("pastille de l'icône", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("ne compte que la réception et les dossiers personnels", () => {
    const types = ["inbox", "custom", "spam", "trash", "sent", "drafts", "archive"];
    expect(types.filter((folderType) => countsAsUnread({ folderType }))).toEqual([
      "inbox",
      "custom",
    ]);
  });

  it("additionne les boîtes, une fois toutes comptées", () => {
    expect(unreadTotal(["a", "b"], { a: {} }, { a: 3 })).toBeNull();
    expect(unreadTotal(["a", "b"], { a: {}, b: {} }, { a: 3, b: 4 })).toBe(7);
    expect(unreadTotal([], {}, {})).toBe(0);
  });

  it("affiche le nombre, et l'efface à zéro", async () => {
    const setAppBadge = vi.fn();
    const clearAppBadge = vi.fn();
    vi.stubGlobal("navigator", { setAppBadge, clearAppBadge });
    await setBadge(5);
    expect(setAppBadge).toHaveBeenCalledWith(5);
    await setBadge(0);
    expect(clearAppBadge).toHaveBeenCalledOnce();
  });

  it("reste sans effet quand le système ne sait pas faire", async () => {
    vi.stubGlobal("navigator", {});
    await expect(setBadge(5)).resolves.toBeUndefined();
    vi.stubGlobal("navigator", { setAppBadge: () => Promise.reject(new Error("refus")) });
    await expect(setBadge(5)).resolves.toBeUndefined();
  });
});
