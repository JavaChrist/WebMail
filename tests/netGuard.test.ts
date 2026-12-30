import { afterEach, describe, expect, it, vi } from "vitest";
import {
  describeMailError,
  isPublicAddress,
  resolveMailHost,
} from "@/lib/mail/netGuard";

vi.mock("@/config/firebase-admin", () => ({ adminAuth: {}, adminDb: {} }));

describe("adresses autorisées pour les serveurs mail", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "192.168.1.1",
    "169.254.169.254",
    "0.0.0.0",
    "::1",
    "fe80::1",
    "fd00::1",
    "::ffff:127.0.0.1",
    "pas-une-ip",
  ])("refuse %s", (ip) => expect(isPublicAddress(ip)).toBe(false));

  it.each(["212.227.15.1", "2001:8d8::1"])("accepte %s", (ip) =>
    expect(isPublicAddress(ip)).toBe(true)
  );

  it("refuse un nom qui pointe vers la machine locale", async () => {
    await expect(resolveMailHost("localhost")).rejects.toThrow("non autorisé");
    vi.stubEnv("MAIL_ALLOW_INSECURE", "true");
    await expect(resolveMailHost("localhost")).resolves.toMatchObject({
      servername: "localhost",
    });
  });

  it("explique les erreurs courantes", () => {
    const auth = describeMailError({ authenticationFailed: true }, "IMAP");
    expect(auth.message).toContain("identifiants refusés");
    const down = describeMailError({ code: "ECONNREFUSED", message: "" }, "SMTP");
    expect(down.message).toContain("injoignable");
  });
});
