import { describe, expect, it } from "vitest";
import { isNewVersion } from "@/lib/appVersion";

describe("détection d'une nouvelle version", () => {
  it("signale une version différente", () => {
    expect(isNewVersion("abc", "def")).toBe(true);
  });

  it("ne signale rien si la version est la même, locale ou illisible", () => {
    expect(isNewVersion("abc", "abc")).toBe(false);
    expect(isNewVersion("dev", "def")).toBe(false);
    expect(isNewVersion("abc", "dev")).toBe(false);
    expect(isNewVersion("abc", "")).toBe(false);
    expect(isNewVersion("abc", undefined)).toBe(false);
  });
});
