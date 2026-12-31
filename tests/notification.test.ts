import { describe, expect, it } from "vitest";
import { buildNotices, readPushTarget } from "@/lib/mail/notification";
import { nextTryDelay } from "@/lib/mail/syncPlan";

const account = { id: "acc", name: "Atelier" };
const mail = (n: number) => ({ id: `m${n}`, sender: `Client ${n}`, subject: `Devis ${n}` });

describe("contenu des notifications", () => {
  it("annonce chaque message et mène à lui", () => {
    const [notice] = buildNotices(account, [mail(1)], true);
    expect(notice).toMatchObject({
      title: "Client 1",
      body: "Devis 1\nAtelier",
      url: "/email?emailId=m1",
      messageId: "m1",
    });
  });

  it("regroupe un gros arrivage", () => {
    const notices = buildNotices(account, [1, 2, 3, 4].map(mail), true);
    expect(notices).toHaveLength(1);
    expect(notices[0].title).toBe("4 nouveaux emails");
    expect(notices[0].body).toBe("Atelier : Client 1, Client 2, Client 3…");
  });

  it("ne révèle ni expéditeur ni objet en mode discret", () => {
    for (const count of [1, 2, 5]) {
      const list = Array.from({ length: count }, (_, i) => mail(i));
      expect(JSON.stringify(buildNotices(account, list, false))).not.toMatch(/Client|Devis/);
    }
  });

  it("reste sous la limite de taille des navigateurs", () => {
    const long = { id: "x", sender: "é".repeat(5000), subject: "🙂".repeat(5000) };
    const [notice] = buildNotices(account, [long], true);
    expect(Buffer.byteLength(JSON.stringify(notice))).toBeLessThan(3000);
  });
});

describe("abonnement d'un appareil", () => {
  const keys = {
    p256dh: Buffer.alloc(65, 4).toString("base64url"),
    auth: Buffer.alloc(16, 1).toString("base64url"),
  };
  const read = (endpoint: string, local = false) => readPushTarget({ endpoint, keys }, local);

  it("accepte les services des navigateurs", () => {
    for (const url of [
      "https://fcm.googleapis.com/fcm/send/abc",
      "https://web.push.apple.com/abc",
      "https://updates.push.services.mozilla.com/wpush/v2/abc",
      "https://wns2-par02p.notify.windows.com/w/?token=abc",
    ]) {
      expect(read(url)?.endpoint).toBe(url);
    }
  });

  it("refuse toute autre adresse", () => {
    for (const url of [
      "http://fcm.googleapis.com/a",
      "https://fcm.googleapis.com.exemple.fr/a",
      "https://fcm.googleapis.com:8443/a",
      "https://a@fcm.googleapis.com/a",
      "https://169.254.169.254/latest",
      "https://127.0.0.1/a",
      "https://faux-push.apple.com/a",
      "pas une adresse",
    ]) {
      expect(read(url)).toBeNull();
    }
    expect(read("https://127.0.0.1:9443/a", true)).not.toBeNull();
  });

  it("refuse des clés invalides", () => {
    expect(readPushTarget({ endpoint: "https://web.push.apple.com/a" })).toBeNull();
    expect(
      readPushTarget({ endpoint: "https://web.push.apple.com/a", keys: { ...keys, auth: "a" } })
    ).toBeNull();
  });
});

describe("boîte en échec", () => {
  it("est relevée de moins en moins souvent, au plus toutes les 6 heures", () => {
    expect(nextTryDelay(1)).toBe(0);
    expect(nextTryDelay(2)).toBe(10 * 60_000);
    expect(nextTryDelay(3)).toBe(20 * 60_000);
    expect(nextTryDelay(50)).toBe(6 * 3600_000);
  });
});
