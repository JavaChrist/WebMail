import { readBirthday, writeBirthday } from "./birthdays";
import { contactCategories, type Contact, type ContactCategory } from "@/types/contact";

/** Import et export vCard 3.0 (lecture tolérante des versions 2.1 et 4.0). */

function escapeValue(value = ""): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/([,;])/g, "\\$1");
}

function unescapeValue(value: string): string {
  return value
    .replace(/\\([\\,;nN])/g, (_, c: string) => (c.toLowerCase() === "n" ? "\n" : c))
    .trim();
}

/** Découpe sur `;` en ignorant les séparateurs échappés. */
function splitFields(value: string): string[] {
  const parts = value.match(/(?:\\.|[^;\\])*(?:;|$)/g) ?? [];
  return parts.map((p) => unescapeValue(p.replace(/;$/, "")));
}

/** Coupe les lignes à 75 octets, sans couper un caractère (RFC 2425). */
function fold(line: string): string {
  const encoder = new TextEncoder();
  const out: string[] = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > 74) {
      out.push(current);
      current = "";
      size = 0;
    }
    current += char;
    size += bytes;
  }
  out.push(current);
  return out.join("\r\n ");
}

export function contactsToVcf(contacts: Contact[]): string {
  return contacts
    .map((c) => {
      const line = (name: string, value?: string) =>
        value ? `${name}:${escapeValue(value)}` : null;
      const hasAddress = c.adresse || c.codePostal || c.ville;
      return [
        "BEGIN:VCARD",
        "VERSION:3.0",
        `N:${escapeValue(c.nom)};${escapeValue(c.prenom)};;;`,
        `FN:${escapeValue([c.prenom, c.nom].filter(Boolean).join(" "))}`,
        line("EMAIL;TYPE=INTERNET", c.email),
        line("TEL", c.telephone),
        line("ORG", c.entreprise),
        hasAddress
          ? `ADR:;;${escapeValue(c.adresse)};${escapeValue(c.ville)};;${escapeValue(c.codePostal)};`
          : null,
        line("BDAY", c.anniversaire),
        line("NOTE", c.notes),
        line(
          "CATEGORIES",
          c.categorie === "other" ? "" : contactCategories[c.categorie]?.label
        ),
        "END:VCARD",
      ]
        .filter((l): l is string => l !== null)
        .map(fold)
        .join("\r\n");
    })
    .join("\r\n")
    .concat("\r\n");
}

function decodeQuotedPrintable(value: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < value.length; i++) {
    const hex = value[i] === "=" ? value.slice(i + 1, i + 3) : "";
    if (/^[0-9a-f]{2}$/i.test(hex)) {
      bytes.push(parseInt(hex, 16));
      i += 2;
    } else {
      bytes.push(...new TextEncoder().encode(value[i]));
    }
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

function parseCard(card: string): Contact | null {
  const contact: Contact = {
    nom: "",
    prenom: "",
    email: "",
    telephone: "",
    entreprise: "",
    adresse: "",
    codePostal: "",
    ville: "",
    notes: "",
    categorie: "other",
  };
  let fullName = "";

  for (const line of card.split("\n")) {
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const [rawName, ...params] = line.slice(0, colon).split(";");
    // « item1.EMAIL » (Apple) désigne la même propriété que « EMAIL ».
    const name = rawName.split(".").pop()?.toUpperCase();
    let value = line.slice(colon + 1);
    if (params.some((p) => /quoted-printable/i.test(p))) {
      value = decodeQuotedPrintable(value);
    }
    // Plusieurs e-mails ou téléphones : on garde le premier.
    switch (name) {
      case "N":
        [contact.nom = "", contact.prenom = ""] = splitFields(value);
        break;
      case "FN":
        fullName = unescapeValue(value);
        break;
      case "EMAIL":
        contact.email ||= unescapeValue(value).replace(/^mailto:/i, "");
        break;
      case "TEL":
        contact.telephone ||= unescapeValue(value).replace(/^tel:/i, "");
        break;
      case "ORG":
        contact.entreprise ||= splitFields(value).filter(Boolean).join(", ");
        break;
      case "ADR":
        if (!contact.adresse && !contact.ville) {
          const [, , street = "", city = "", , zip = ""] = splitFields(value);
          contact.adresse = street;
          contact.ville = city;
          contact.codePostal = zip;
        }
        break;
      case "CATEGORIES": {
        // Seules les nôtres sont reprises : d'autres logiciels ont les leurs.
        const labels = unescapeValue(value).toLowerCase().split(",");
        const known = (Object.keys(contactCategories) as ContactCategory[]).find((key) =>
          labels.includes(contactCategories[key].label.toLowerCase())
        );
        if (known) contact.categorie = known;
        break;
      }
      case "BDAY": {
        const birthday = readBirthday(unescapeValue(value));
        if (birthday) contact.anniversaire = writeBirthday(birthday);
        break;
      }
      case "NOTE":
        contact.notes ||= unescapeValue(value);
        break;
    }
  }

  // Le nom est obligatoire dans l'application : repli sur ce qui est connu.
  if (!contact.nom) {
    if (contact.prenom) {
      contact.nom = contact.prenom;
      contact.prenom = "";
    } else {
      contact.nom = fullName || contact.entreprise || contact.email;
    }
  }
  return contact.nom ? contact : null;
}

export function parseVcf(text: string): Contact[] {
  const unfolded = text
    .replace(/\r\n?/g, "\n")
    // Continuation quoted-printable (vCard 2.1), puis repli standard.
    .replace(/=\n[ \t]?(?=.*)/g, (m, offset: number, all: string) => {
      const start = all.lastIndexOf("\n", offset - 1) + 1;
      return /^[^:]*quoted-printable/i.test(all.slice(start, offset)) ? "" : m;
    })
    .replace(/\n[ \t]/g, "");
  return unfolded
    .split(/^BEGIN:VCARD[ \t]*$/im)
    .slice(1)
    .map((card) => parseCard(card.split(/^END:VCARD/im)[0]))
    .filter((c): c is Contact => c !== null);
}
