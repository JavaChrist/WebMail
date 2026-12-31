import { describe, expect, it } from "vitest";
import { awayState, deservesReply, readAways, type Away } from "@/lib/mail/away";
import { parseMessage } from "@/lib/mail/messageParser";

const DAY = 86_400_000;
const now = Date.UTC(2027, 0, 10, 12);
const away: Away = {
  accountId: "a",
  enabled: true,
  start: now - DAY,
  end: now + DAY,
  subject: "",
  text: "Absent",
  since: now - DAY / 2,
};
const own = "contact@atelier-demo.fr";

async function receive(headers: string, received = now) {
  const parsed = await parseMessage(Buffer.from(`${headers}\r\n\r\nBonjour`));
  return deservesReply(away, own, { ...parsed, received: new Date(received) });
}
const person = `From: Lina <lina@exemple.fr>\r\nTo: ${own}\r\nSubject: Devis`;

describe("message d'absence", () => {
  it("connaît son état", () => {
    expect(awayState(undefined, now)).toBe("off");
    expect(awayState({ ...away, enabled: false }, now)).toBe("off");
    expect(awayState(away, now)).toBe("active");
    expect(awayState(away, now - 2 * DAY)).toBe("planned");
    expect(awayState(away, now + DAY)).toBe("over");
    expect(awayState({ ...away, end: 0 }, now + 900 * DAY)).toBe("active");
  });

  it("répond à une personne, y compris sur un alias du domaine", async () => {
    expect(await receive(person)).toBe(true);
    expect(await receive(person.replace(own, "devis@atelier-demo.fr"))).toBe(true);
    expect(await receive(`${person}\r\nAuto-Submitted: no`)).toBe(true);
  });

  it("ne répond pas aux messages d'avant l'activation ni hors période", async () => {
    expect(await receive(person, away.since - 1)).toBe(false);
    expect(await receive(person, away.end)).toBe(false);
  });

  it.each([
    "Auto-Submitted: auto-replied",
    "Auto-Submitted: auto-generated",
    "Precedence: bulk",
    "Precedence: list",
    "List-Id: <liste.exemple.fr>",
    "List-Unsubscribe: <https://exemple.fr/stop>",
    "X-Auto-Response-Suppress: All",
    "Return-Path: <>",
    "X-Spam-Flag: YES",
  ])("ne répond pas à une machine (%s)", async (header) => {
    expect(await receive(`${person}\r\n${header}`)).toBe(false);
  });

  it("ne répond ni aux robots, ni à soi-même, ni aux copies cachées", async () => {
    for (const from of [
      "no-reply@exemple.fr",
      "noreply@exemple.fr",
      "ne-pas-repondre@exemple.fr",
      "MAILER-DAEMON@exemple.fr",
      "bounce+123@exemple.fr",
      own,
    ]) {
      expect(await receive(person.replace("lina@exemple.fr", from))).toBe(false);
    }
    expect(await receive(person.replace(`To: ${own}`, "To: autre@ailleurs.fr"))).toBe(false);
  });

  it("nettoie les réglages reçus", () => {
    expect(readAways("x")).toBeUndefined();
    const [first, ...rest] = readAways([
      { accountId: "a", enabled: true, text: "Absent", subject: "Congés\r\nBcc: x@y.fr", end: -4 },
      { accountId: "", enabled: true, text: "x" },
      null,
    ])!;
    expect(rest).toEqual([]);
    expect(first).toMatchObject({ enabled: true, start: 0, end: 0, subject: "Congés Bcc: x@y.fr" });
    expect(readAways([{ accountId: "a", enabled: true, text: " " }])![0].enabled).toBe(false);
  });
});
