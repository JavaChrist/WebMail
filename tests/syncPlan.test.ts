import { describe, expect, it } from "vitest";
import {
  diffFolder,
  legacyWindowFloor,
  planBackfill,
  planNew,
} from "@/lib/mail/syncPlan";

const range = (a: number, b: number) =>
  Array.from({ length: b - a + 1 }, (_, i) => a + i);

describe("plan de synchronisation", () => {
  it("importe tous les nouveaux messages, même au-delà d'une passe", () => {
    const uids = range(1, 250);
    let last = 100;
    const seen: number[] = [];
    for (let pass = planNew(uids, last, 60); pass.length; pass = planNew(uids, last, 60)) {
      seen.push(...pass);
      last = Math.max(...pass);
    }
    expect(seen).toEqual(range(101, 250));
  });

  it("remonte l'historique du plus récent au plus ancien sans trou", () => {
    const uids = [3, 8, 9, 20, 21];
    expect(planBackfill(uids, 22, 2)).toEqual([21, 20]);
    expect(planBackfill(uids, 20, 2)).toEqual([9, 8]);
    expect(planBackfill(uids, 8, 2)).toEqual([3]);
    expect(planBackfill(uids, 3, 2)).toEqual([]);
  });

  it("situe la fenêtre déjà importée par l'ancienne version", () => {
    expect(legacyWindowFloor(range(1, 200), 180, 60)).toBe(121);
    expect(legacyWindowFloor([5, 6], 6, 60)).toBe(5);
    expect(legacyWindowFloor([], 6, 60)).toBe(7);
  });

  it("repère les messages supprimés et les changements d'état", () => {
    const local = [
      { id: "a", uid: 1, read: false, starred: false },
      { id: "b", uid: 2, read: false, starred: false },
      { id: "c", uid: 3, read: true, starred: true },
    ];
    const server = new Map([
      [2, { seen: true, flagged: false }],
      [3, { seen: true, flagged: true }],
    ]);
    const { gone, changed } = diffFolder(local, server, false);
    expect(gone.map((d) => d.id)).toEqual(["a"]);
    expect(changed).toEqual([{ id: "b", read: true, starred: false }]);
    expect(diffFolder(local, server, true).changed).toEqual([]);
  });
});
