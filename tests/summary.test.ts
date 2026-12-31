import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pendingSummaries } from "@/lib/mail/summary";
import type { MailMessage } from "@/types/mail";

const docs: Record<string, Record<string, unknown>> = {};
const update = vi.fn(async () => undefined);
vi.mock("@/config/firebase-admin", () => ({
  adminAuth: { verifyIdToken: async () => ({ uid: "moi" }) },
  adminDb: {
    collection: () => ({ doc: (id: string) => id }),
    getAll: async (...ids: string[]) =>
      ids.map((id) => ({ id, data: () => docs[id], ref: { update } })),
  },
}));

const LONG = "Votre contrat se termine le 8 janvier. ".repeat(10);

describe("POST /api/mail/summary", () => {
  const model = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () =>
    Response.json({ content: [{ type: "text", text: '{"summary":"Fin du contrat."}' }] })
  );
  const post = async (body: object) => {
    const { POST } = await import("@/app/api/mail/summary/route");
    const res = await POST(
      new Request("http://x", {
        method: "POST",
        headers: { Authorization: "Bearer jeton" },
        body: JSON.stringify(body),
      })
    );
    return { status: res.status, body: await res.json() };
  };
  beforeEach(() => {
    vi.stubEnv("ANTHROPIC_API_KEY", "cle-fictive");
    vi.stubGlobal("fetch", model);
    model.mockClear();
    update.mockClear();
    for (const id in docs) delete docs[id];
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("résume une fois, puis réutilise le résumé gardé", async () => {
    docs.a = { userId: "moi", contentText: LONG };
    const summary = { text: "Fin du contrat.", length: "short", lang: "français" };
    expect((await post({ messageIds: ["a"] })).body).toEqual({ summaries: { a: summary } });
    expect(update).toHaveBeenCalledWith({ summary });
    docs.a.summary = summary;
    expect((await post({ messageIds: ["a"] })).body).toEqual({ summaries: { a: summary } });
    expect(model).toHaveBeenCalledTimes(1);
    await post({ messageIds: ["a"], length: "detailed" });
    expect(model).toHaveBeenCalledTimes(2);
  });
  it("n'envoie jamais le message d'un autre utilisateur", async () => {
    docs.a = { userId: "autre", contentText: LONG };
    expect((await post({ messageIds: ["a"] })).status).toBe(404);
    expect(model).not.toHaveBeenCalled();
  });
  it("d'office, laisse de côté les messages très courts", async () => {
    docs.a = { userId: "moi", contentText: "Merci !" };
    expect((await post({ messageIds: ["a"], auto: true })).body).toEqual({ summaries: {} });
    expect(model).not.toHaveBeenCalled();
  });
  it("refuse plus de 10 messages", async () => {
    const messageIds = Array.from({ length: 11 }, (_, i) => `m${i}`);
    expect((await post({ messageIds })).status).toBe(400);
  });
});

it("ne retient que les 10 plus récents, sans exclus ni déjà résumés", () => {
  const list = Array.from({ length: 12 }, (_, i) => ({
    id: `m${i}`,
    from: { email: i === 1 ? "pub@promo.fr" : "a@b.fr" },
    summary: i === 2 ? { text: "x", length: "short", lang: "français" } : undefined,
  })) as MailMessage[];
  const options = { length: "short", lang: "français", excluded: ["@promo.fr"] } as const;
  expect(
    pendingSummaries(list, { ...options, excluded: [...options.excluded] }).map((m) => m.id)
  ).toEqual(["m0", "m3", "m4", "m5", "m6", "m7", "m8", "m9"]);
});
