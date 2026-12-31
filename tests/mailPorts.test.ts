import { describe, expect, it } from "vitest";
import { directTls } from "../src/lib/mail/mailPorts";
import { describeMailError } from "../src/lib/mail/netGuard";

describe("chiffrement selon le port", () => {
  it("corrige une case SSL qui contredit un port standard", () => {
    for (const port of [465, 993]) expect(directTls(port, false)).toBe(true);
    for (const port of [25, 143, 587]) expect(directTls(port, true)).toBe(false);
  });
  it("respecte le choix sur un autre port", () => {
    expect(directTls(2525, true)).toBe(true);
    expect(directTls(2525, false)).toBe(false);
  });
});

describe("messages d'erreur TLS", () => {
  const text = (message: string, code = "ESOCKET") =>
    describeMailError(Object.assign(new Error(message), { code }), "SMTP").message;
  it("distingue le nom, le port et l'absence de réponse", () => {
    expect(text("Hostname/IP does not match certificate's altnames")).toContain("smtp.ionos.fr");
    expect(text("SSL routines:tls_validate_record_header:wrong version number")).toContain("port");
    expect(text("Greeting never received", "ETIMEDOUT")).toContain("injoignable");
    expect(text("self-signed certificate")).toContain("certificat ou TLS");
  });
});
