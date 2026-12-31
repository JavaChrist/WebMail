import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

// Vercel charge les dépendances serveur sans `require()` de modules ES : une
// dépendance qui en a besoin fonctionne en local mais plante toutes les API.
describe("dépendances serveur", () => {
  it.each([
    "firebase-admin/app",
    "firebase-admin/auth",
    "firebase-admin/firestore",
    "firebase-admin/storage",
    "imapflow",
    "mailparser",
    "nodemailer",
    "crypto-js",
    "web-push",
  ])("%s se charge comme sur Vercel", (name) => {
    expect(() =>
      execFileSync(
        process.execPath,
        ["--no-experimental-require-module", "-e", `require("${name}")`],
        { stdio: "pipe", env: { ...process.env, NODE_OPTIONS: "" } }
      )
    ).not.toThrow();
  }, 20_000);
});
