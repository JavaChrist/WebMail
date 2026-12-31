import { describe, expect, it } from "vitest";
import { clampHtml, clampToBytes, parseMessage } from "@/lib/mail/messageParser";

describe("analyse des messages", () => {
  it("conserve les accents d'un message ISO-8859-1 en 8 bits", async () => {
    const source = Buffer.concat([
      Buffer.from(
        "From: =?iso-8859-1?Q?Andr=E9?= <a@x.fr>\r\nReply-To: r@x.fr\r\nTo: b@y.fr\r\nSubject: =?iso-8859-1?Q?R=E9union?=\r\nContent-Type: text/plain; charset=iso-8859-1\r\nContent-Transfer-Encoding: 8bit\r\n\r\n"
      ),
      Buffer.from("Déjà reçu, à bientôt", "latin1"),
    ]);
    const message = await parseMessage(source);
    expect(message.from).toEqual({ email: "a@x.fr", name: "André" });
    expect(message.replyTo).toEqual([{ email: "r@x.fr" }]);
    expect(message.subject).toBe("Réunion");
    expect(message.contentText.trim()).toBe("Déjà reçu, à bientôt");
    expect(message.hasAttachments).toBe(false);
  });

  it("reste sous la limite Firestore", () => {
    const clamped = clampToBytes("é".repeat(1000), 101);
    expect(clamped).toContain("tronqué");
    expect(clamped).not.toContain("\uFFFD");
    const html = `<p>ok</p><img src="data:image/png;base64,${"A".repeat(900_000)}">`;
    expect(clampHtml(html)).toBe('<p>ok</p><img src="">');
  });
});
