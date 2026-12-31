import { describe, expect, it } from "vitest";
import { filterMessages, neighbour } from "@/lib/mail/listFilter";
import type { MailMessage } from "@/types/mail";

const mail = (id: string, extra = {}) => ({ id, read: false, ...extra }) as MailMessage;

describe("message précédent et suivant", () => {
  const list = [mail("a"), mail("b", { isDraft: true }), mail("c")];

  it("suit l'ordre de la liste et saute les brouillons", () => {
    expect(neighbour(list, "a", 1)?.id).toBe("c");
    expect(neighbour(list, "c", -1)?.id).toBe("a");
  });

  it("s'arrête aux deux bouts, ou si le message n'est pas dans la liste", () => {
    expect(neighbour(list, "a", -1)).toBeUndefined();
    expect(neighbour(list, "c", 1)).toBeUndefined();
    expect(neighbour(list, "x", 1)).toBeUndefined();
    expect(neighbour(list, undefined, 1)).toBeUndefined();
  });

  it("garde dans « Non lus » les messages qu'on vient d'y lire", () => {
    const messages = [mail("a", { read: true }), mail("b", { read: true }), mail("c")];
    const ids = filterMessages(messages, "unread", new Set(["b"])).map((m) => m.id);
    expect(ids).toEqual(["b", "c"]);
  });
});
