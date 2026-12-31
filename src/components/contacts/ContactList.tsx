"use client";
import { useState } from "react";
import Link from "next/link";
import { Building2, Copy, Mail, MapPin, Phone } from "lucide-react";
import { useSettings } from "@/context/SettingsContext";
import { contactName, mapUrl } from "@/lib/contacts";
import { Contact, contactCategories } from "./ContactModal";

interface ContactListProps {
  contacts: Contact[];
  onContactSelect: (contact: Contact) => void;
  viewMode: "grid" | "list";
}

const ACTION =
  "flex h-9 w-9 flex-none items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-accent-text";

export default function ContactList({
  contacts,
  onContactSelect,
  viewMode,
}: ContactListProps) {
  const { nameFormat, maps } = useSettings().settings.contacts;
  const [copied, setCopied] = useState<string | null>(null);

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(`${text} copié`);
    } catch {
      setCopied("La copie a échoué");
    }
    setTimeout(() => setCopied(null), 3000);
  };

  if (contacts.length === 0) {
    return (
      <p className="rounded-[14px] bg-surface py-12 text-center text-sm text-muted">
        Aucun contact trouvé
      </p>
    );
  }

  const row = (
    icon: React.ReactNode,
    text: string,
    label: string,
    href: string | null,
    external = false
  ) => (
    <div className="flex items-center gap-1 text-sm">
      {!href ? (
        <span className={`${ACTION} pointer-events-none`}>{icon}</span>
      ) : external || !href.startsWith("/") ? (
        <a
          href={href}
          title={label}
          aria-label={label}
          className={ACTION}
          {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        >
          {icon}
        </a>
      ) : (
        <Link href={href} title={label} aria-label={label} className={ACTION}>
          {icon}
        </Link>
      )}
      <span className="min-w-0 flex-1 truncate">{text}</span>
    </div>
  );

  return (
    <>
      <div
        className={
          viewMode === "grid"
            ? "grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
            : "divide-y divide-line overflow-hidden rounded-[14px] bg-surface"
        }
      >
        {contacts.map((contact) => {
          const name = contactName(contact, nameFormat);
          const category = contactCategories[contact.categorie] ?? contactCategories.other;
          const address = [contact.adresse, contact.codePostal, contact.ville]
            .filter(Boolean)
            .join(", ");
          return (
            <article
              key={contact.id}
              className={
                viewMode === "grid"
                  ? "flex flex-col gap-2.5 rounded-[14px] bg-surface p-4"
                  : "flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-[var(--row-y)]"
              }
            >
              <button
                type="button"
                onClick={() => onContactSelect(contact)}
                title="Modifier ce contact"
                className="flex min-w-0 items-center gap-3 text-left md:min-w-[240px]"
              >
                <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-subtle text-sm font-semibold uppercase">
                  {(contact.prenom[0] ?? "") + (contact.nom[0] ?? "")}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold hover:underline">{name}</span>
                  <span className="flex items-center gap-1.5 text-xs text-muted">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: category.color }}
                    />
                    {category.label}
                  </span>
                </span>
              </button>
              <div
                className={
                  viewMode === "grid"
                    ? "flex flex-col"
                    : "flex min-w-0 flex-[1_1_300px] flex-wrap gap-x-4 [&>*]:min-w-0 [&>*]:flex-[1_1_220px]"
                }
              >
                {contact.email && (
                  <div className="flex items-center">
                    <div className="min-w-0 flex-1">
                      {row(
                        <Mail size={17} />,
                        contact.email,
                        "Écrire un email",
                        `/email?to=${encodeURIComponent(contact.email)}`
                      )}
                    </div>
                    <button
                      type="button"
                      title="Copier l'email"
                      aria-label="Copier l'email"
                      onClick={() => copy(contact.email)}
                      className={ACTION}
                    >
                      <Copy size={15} />
                    </button>
                  </div>
                )}
                {contact.telephone && (
                  <div className="flex items-center">
                    <div className="min-w-0 flex-1">
                      {row(
                        <Phone size={17} />,
                        contact.telephone,
                        "Appeler",
                        `tel:${contact.telephone}`
                      )}
                    </div>
                    <button
                      type="button"
                      title="Copier le numéro"
                      aria-label="Copier le numéro"
                      onClick={() => copy(contact.telephone)}
                      className={ACTION}
                    >
                      <Copy size={15} />
                    </button>
                  </div>
                )}
                {contact.entreprise &&
                  row(<Building2 size={17} />, contact.entreprise, "", null)}
                {address &&
                  row(
                    <MapPin size={17} />,
                    address,
                    "Ouvrir la carte",
                    mapUrl(contact, maps),
                    true
                  )}
              </div>
            </article>
          );
        })}
      </div>
      {copied && (
        <div
          role="status"
          className="fixed bottom-20 right-4 z-50 rounded-lg bg-rail px-4 py-2.5 text-sm text-white shadow-lg md:bottom-4"
        >
          {copied}
        </div>
      )}
    </>
  );
}
