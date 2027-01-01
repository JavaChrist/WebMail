import { beforeAll, describe, expect, it } from "vitest";
import {
  answerUrl,
  checkAuthorize,
  registeredId,
} from "@/lib/connector/authorizeRequest";
import { parseDate, toParis } from "@/lib/connector/dates";
import { resolveRecipient } from "@/lib/connector/recipients";
import { readRights } from "@/lib/connector/rights";
import { freeSpans } from "@/lib/connector/slots";
import { readToken, signToken } from "@/lib/connector/tokens";

const ORIGIN = "https://webmail.exemple.fr";
const CLAUDE = "https://claude.ai/api/mcp/auth_callback";

const ask = (patch: { [name: string]: string | undefined } = {}) =>
  checkAuthorize(
    new URLSearchParams({
      response_type: "code",
      client_id: "https://claude.ai/oauth/client",
      redirect_uri: CLAUDE,
      code_challenge: "a".repeat(43),
      code_challenge_method: "S256",
      state: "x",
      resource: `${ORIGIN}/mcp`,
      ...(patch as Record<string, string>),
    }),
    ORIGIN
  );

describe("demande de connexion", () => {
  it("accepte Claude et ChatGPT à leurs adresses officielles", () => {
    expect(ask()).toHaveProperty("request.clientName", "Claude");
    expect(ask({ client_id: "claude" })).toHaveProperty("request");
    for (const path of ["connector_platform_oauth_redirect", "connector/oauth/abc-123"]) {
      expect(
        ask({
          client_id: "https://chatgpt.com/oauth/client.json",
          redirect_uri: `https://chatgpt.com/${path}`,
        })
      ).toHaveProperty("request.clientName", "ChatGPT");
    }
  });

  it.each([
    { redirect_uri: "https://mechant.fr/retour" },
    { redirect_uri: `${CLAUDE}.mechant.fr` },
    { redirect_uri: "https://chatgpt.com/connector_platform_oauth_redirect" },
    { client_id: "https://claude.ai.mechant.fr/client" },
    { client_id: "inconnu" },
  ])("refuse sur place %o", (patch) => {
    expect(ask(patch)).toHaveProperty("refused");
  });

  it("rend les autres erreurs à l'assistant, avec state et iss", () => {
    for (const [patch, error] of [
      [{ code_challenge_method: "plain" }, "invalid_request"],
      [{ code_challenge: "" }, "invalid_request"],
      [{ response_type: "token" }, "unsupported_response_type"],
      [{ resource: "https://ailleurs.fr/mcp" }, "invalid_target"],
    ] as const) {
      const result = ask(patch);
      if (!("back" in result)) throw new Error("erreur attendue");
      const params = new URL(result.back).searchParams;
      expect(params.get("error")).toBe(error);
      expect(params.get("state")).toBe("x");
      expect(params.get("iss")).toBe(ORIGIN);
    }
  });

  it("garde state vide et l'omet s'il est absent", () => {
    const url = (state: string | null) =>
      new URL(answerUrl({ redirectUri: CLAUDE, state }, ORIGIN, { code: "c" })).searchParams;
    expect(url("").get("state")).toBe("");
    expect(url(null).has("state")).toBe(false);
  });

  it("n'enregistre que des adresses connues", () => {
    expect(registeredId([CLAUDE])).toBe("claude");
    expect(registeredId([CLAUDE, "https://mechant.fr"])).toBeNull();
    expect(registeredId([])).toBeNull();
  });
});

describe("jetons", () => {
  beforeAll(() => {
    process.env.ENCRYPTION_KEY = "clé de test";
  });
  const claims = { kind: "access", grantId: "abc123", value: 42 } as const;

  it("se relit seulement intact, pour la même adresse", () => {
    const token = signToken(claims, `${ORIGIN}/mcp`);
    expect(readToken(token, `${ORIGIN}/mcp`)).toEqual(claims);
    expect(readToken(token, "https://ailleurs.fr/mcp")).toBeNull();
    expect(readToken(token.replace(".42.", ".99."), `${ORIGIN}/mcp`)).toBeNull();
    expect(readToken(token.replace("wma_", "wmr_"), `${ORIGIN}/mcp`)).toBeNull();
    expect(readToken("", `${ORIGIN}/mcp`)).toBeNull();
  });
});

describe("dates à l'heure de Paris", () => {
  it("suit l'heure d'été et d'hiver", () => {
    expect(parseDate("2027-01-04T09:00", "d").toISOString()).toBe("2027-01-04T08:00:00.000Z");
    expect(parseDate("2027-07-04 09:00", "d").toISOString()).toBe("2027-07-04T07:00:00.000Z");
    expect(toParis(new Date("2027-07-04T07:00:00Z"))).toBe("2027-07-04T09:00:00+02:00");
    // Jour du changement d'heure, après 2 h.
    expect(parseDate("2027-03-28T04:00", "d").toISOString()).toBe("2027-03-28T02:00:00.000Z");
  });
  it("respecte un fuseau donné et les dates seules", () => {
    expect(parseDate("2027-01-04T09:00:00Z", "d").toISOString()).toBe("2027-01-04T09:00:00.000Z");
    expect(parseDate("2027-01-04", "d", true).toISOString()).toBe("2027-01-04T22:59:59.000Z");
  });
  it.each(["demain", "2027-02-31", "2027-01-04T25:00", "2027-02-31T10:00Z"])(
    "refuse « %s »",
    (value) => {
      expect(() => parseDate(value, "d")).toThrow("date invalide");
    }
  );
});

it("ne garde que des droits connus", () => {
  expect(readRights(["contacts", "admin", "mail"])).toEqual(["mail", "contacts"]);
  expect(readRights("mail")).toEqual([]);
  // Les droits de l'un ne valent jamais pour l'autre.
  expect(readRights(["booking", "send", "admin"], "key")).toEqual(["send", "booking"]);
  expect(readRights(["mail", "send"])).toEqual(["mail"]);
});

describe("assistant personnel", () => {
  const hours = { dayStart: 9, dayEnd: 18, workDays: [1, 2, 3, 4, 5] };
  const span = (start: string, end: string) => ({
    start: parseDate(start, "start"),
    end: parseDate(end, "end", true),
  });
  const shown = (busy: ReturnType<typeof span>[], from: string, to: string, minutes = 30) =>
    freeSpans(busy, span(from, to), hours, minutes).map((s) =>
      [s.start, s.end].map((d) => toParis(d).slice(5, 16)).join(" ")
    );

  it("ne propose que les heures de travail libres", () => {
    // Le 4 janvier 2027 est un lundi.
    expect(shown([], "2027-01-02", "2027-01-04")).toEqual(["01-04T09:00 01-04T18:00"]);
    expect(
      shown(
        [
          span("2027-01-04T10:00", "2027-01-04T12:00"),
          span("2027-01-04T11:00", "2027-01-04T11:30"),
          span("2027-01-04T12:15", "2027-01-04T14:00"),
        ],
        "2027-01-04",
        "2027-01-04"
      )
    ).toEqual(["01-04T09:00 01-04T10:00", "01-04T14:00 01-04T18:00"]);
  });

  it("suit les changements d'heure et les événements de plusieurs jours", () => {
    expect(shown([], "2027-03-26", "2027-03-29")).toEqual([
      "03-26T09:00 03-26T18:00",
      "03-29T09:00 03-29T18:00",
    ]);
    expect(
      shown([span("2027-01-04T17:00", "2027-01-06T10:00")], "2027-01-04", "2027-01-06")
    ).toEqual(["01-04T09:00 01-04T17:00", "01-06T10:00 01-06T18:00"]);
  });

  it("n'écrit qu'à la personne et à ses contacts", () => {
    const known = [
      { name: "Léa Roux", email: "lea@x.fr" },
      { name: "Paul Petit", email: "paul@x.fr" },
      { name: "Paul Grand", email: "grand@x.fr" },
    ];
    const to = (wanted: string) => resolveRecipient(wanted, known, [{ email: "moi@x.fr" }]);
    expect(to("Moi")).toBe("moi@x.fr");
    expect(to("lea roux")).toBe("lea@x.fr");
    expect(to("LEA@x.fr")).toBe("lea@x.fr");
    for (const wrong of ["Paul", "x@mechant.fr", "lea@x.fr, x@mechant.fr", "", "Zoé"]) {
      expect(() => to(wrong)).toThrow("Envoi impossible");
    }
    const anyone = (wanted: string) => resolveRecipient(wanted, known, [], true);
    expect(anyone("x@client.fr")).toBe("x@client.fr");
    expect(() => anyone("x@client.fr, y@client.fr")).toThrow("introuvable");
  });
});
