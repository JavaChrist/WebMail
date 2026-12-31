import { afterEach, describe, expect, it, vi } from "vitest";
import { escapeText, parseMarked, toBatches } from "@/lib/mail/translationMarkup";
import { runSegments } from "@/lib/mail/aiService";

describe("repères de mise en forme", () => {
  it("relit les repères, même déplacés par la traduction", () => {
    expect(parseMarked("<x2/>Lisez <g1>la <g3>note</g3></g1> &lt;b&gt;", [1, 3], [2])).toEqual([
      { id: 2, children: null },
      "Lisez ",
      { id: 1, children: ["la ", { id: 3, children: ["note"] }] },
      " <b>",
    ]);
  });
  it.each([
    ["manquant", "Bonjour"],
    ["répété", "<g1>a</g1><g1>b</g1>"],
    ["inconnu", "<g1>a</g1><x9/>"],
    ["non fermé", "<g1>a"],
    ["fermé sans être ouvert", "a</g1>"],
  ])("refuse un repère %s", (_, text) => {
    expect(parseMarked(text, [1], [])).toBeNull();
  });
  it("ne perd pas les chevrons ni les & du message", () => {
    const text = "a &lt; b & c > d";
    expect(parseMarked(escapeText(text), [], [])).toEqual([text]);
  });
  it("garde l'ordre et tous les textes dans les envois", () => {
    const texts = ["aaaa", "bbbb", "c", "dddddddddddd", "e"];
    const batches = toBatches(texts, 8, 2);
    expect(batches).toEqual([["aaaa", "bbbb"], ["c"], ["dddddddddddd"], ["e"]]);
  });
});

describe("runSegments", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  const answer = (body: object) => {
    vi.stubEnv("ANTHROPIC_API_KEY", "cle-fictive");
    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () =>
      Response.json(body)
    );
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  };
  const text = (value: unknown) => ({
    stop_reason: "end_turn",
    content: [{ type: "text", text: JSON.stringify(value) }],
  });

  it("remet les passages dans l'ordre et signale les oublis", async () => {
    const fetchMock = answer(
      text({ passages: [{ id: 2, text: "Trois" }, { id: 0, text: "Un" }] })
    );
    expect(await runSegments("translate", ["One", "Two", "Three"])).toEqual(["Un", null, "Trois"]);
    const body = JSON.parse(String(fetchMock.mock.calls[0][1].body));
    expect(body.output_config.format.type).toBe("json_schema");
    expect(JSON.parse(body.messages[0].content)[1]).toEqual({ id: 1, text: "Two" });
  });
  it("refuse une réponse coupée, refusée ou illisible", async () => {
    answer({ stop_reason: "max_tokens", content: [] });
    await expect(runSegments("translate", ["One"])).rejects.toThrow(/incomplète/);
    answer({ stop_reason: "refusal", content: [] });
    await expect(runSegments("translate", ["One"])).rejects.toThrow(/refusé/);
    answer({ stop_reason: "end_turn", content: [{ type: "text", text: "non" }] });
    await expect(runSegments("translate", ["One"])).rejects.toThrow(/illisible/);
  });
});
