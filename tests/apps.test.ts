import { describe, expect, it } from "vitest";
import { APP_PATHS, moveApp, readAppOrder, readHiddenApps } from "@/lib/apps";

describe("barre des applications", () => {
  it("complète un ordre ancien et écarte l'inconnu", () => {
    expect(readAppOrder(["/app", "/drive", "/app", "/email"])).toEqual([
      "/app",
      "/email",
      "/calendar",
      "/tasks",
      "/contacts",
    ]);
    expect(readAppOrder("x")).toBeUndefined();
    expect(readHiddenApps(["/tasks", "/drive"])).toEqual(["/tasks"]);
  });

  it("déplace d'un cran sans sortir de la liste", () => {
    const order = [...APP_PATHS];
    expect(moveApp(order, "/calendar", -1).slice(0, 2)).toEqual(["/calendar", "/email"]);
    expect(moveApp(order, "/email", -1)).toEqual(order);
    expect(moveApp(order, "/app", 1)).toEqual(order);
  });
});
