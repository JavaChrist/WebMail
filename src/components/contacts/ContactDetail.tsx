"use client";

import Link from "next/link";
import {
  ArrowLeft,
  Building2,
  Copy,
  Gift,
  Mail,
  MapPin,
  Pencil,
  Phone,
  StickyNote,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import SelectMenu from "@/components/SelectMenu";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "@/components/settings/ui";
import { useSettings } from "@/context/SettingsContext";
import { birthdayLabel } from "@/lib/birthdays";
import { initials, nameColor, type ContactEntry } from "@/lib/contactBook";
import { mapUrl } from "@/lib/contacts";
import { contactCategories, type Contact, type ContactCategory } from "@/types/contact";

const ICON_BUTTON =
  "flex h-11 w-11 flex-none items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink";

const writeTo = (email: string) => `/email?to=${encodeURIComponent(email)}`;

/** Fiche ouverte : un contact, ou toutes les fiches du même nom. */
export default function ContactDetail({
  entry,
  onBack,
  onEdit,
  onDelete,
  onCategorize,
  onCopy,
}: {
  entry: ContactEntry;
  onBack: () => void;
  onEdit: (contact: Contact) => void;
  onDelete: (contacts: Contact[]) => void;
  onCategorize: (contacts: Contact[], category: ContactCategory) => void;
  onCopy: (text: string) => void;
}) {
  const { maps } = useSettings().settings.contacts;
  const { name, contacts } = entry;
  const [first] = contacts;
  const single = contacts.length === 1;
  const sameCategory = contacts.every((c) => c.categorie === first.categorie);

  const line = (
    Icon: LucideIcon,
    label: string,
    text: string | undefined,
    { href, copy = false }: { href?: string | null; copy?: boolean } = {}
  ) => {
    if (!text) return null;
    const link = "break-words text-accent-text hover:underline";
    return (
      <div className="flex min-h-[56px] items-center gap-3.5 border-b py-2 last:border-b-0">
        <Icon size={18} aria-hidden="true" className="flex-none text-muted" />
        <div className="min-w-0 flex-1">
          <dt className="text-xs text-muted">{label}</dt>
          <dd className="whitespace-pre-wrap break-words text-sm">
            {!href ? (
              text
            ) : href.startsWith("/") ? (
              <Link href={href} className={link}>
                {text}
              </Link>
            ) : (
              <a
                href={href}
                className={link}
                {...(href.startsWith("http")
                  ? { target: "_blank", rel: "noopener noreferrer" }
                  : {})}
              >
                {text}
              </a>
            )}
          </dd>
        </div>
        {copy && (
          <button
            type="button"
            title="Copier"
            aria-label={`Copier ${text}`}
            onClick={() => onCopy(text)}
            className={ICON_BUTTON}
          >
            <Copy size={16} />
          </button>
        )}
      </div>
    );
  };

  const fields = (contact: Contact) => (
    <dl>
      {line(Mail, "Email", contact.email, { href: writeTo(contact.email), copy: true })}
      {line(Phone, "Téléphone", contact.telephone, {
        href: `tel:${contact.telephone}`,
        copy: true,
      })}
      {line(Building2, "Entreprise", contact.entreprise)}
      {line(Gift, "Anniversaire", birthdayLabel(contact.anniversaire))}
      {line(
        MapPin,
        "Adresse",
        [contact.adresse, [contact.codePostal, contact.ville].filter(Boolean).join(" ")]
          .filter(Boolean)
          .join(", "),
        { href: mapUrl(contact, maps) }
      )}
      {line(StickyNote, "Notes", contact.notes)}
    </dl>
  );

  return (
    <div className="h-full w-full overflow-y-auto bg-surface pb-8">
      <div className="flex h-[60px] items-center border-b px-2 lg:hidden">
        <button
          type="button"
          onClick={onBack}
          aria-label="Retour à la liste"
          className={ICON_BUTTON}
        >
          <ArrowLeft size={20} />
        </button>
      </div>

      <div className="mx-auto max-w-[680px] px-5 pt-6 md:px-8">
        <div className="flex items-center gap-4">
          <span
            aria-hidden="true"
            className="flex h-16 w-16 flex-none items-center justify-center rounded-full text-xl font-semibold text-white"
            style={{ backgroundColor: nameColor(name) }}
          >
            {initials(name)}
          </span>
          <div className="min-w-0">
            <h2 className="break-words font-title text-[1.5rem] font-semibold leading-tight">
              {name}
            </h2>
            {!single && (
              <p className="mt-1 text-sm text-muted">
                {contacts.length} fiches portent ce nom
              </p>
            )}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          {single && first.email && (
            <Link href={writeTo(first.email)} className={PRIMARY_BUTTON}>
              <Mail size={17} />
              Écrire
            </Link>
          )}
          {single && first.telephone && (
            <a href={`tel:${first.telephone}`} className={SECONDARY_BUTTON}>
              <Phone size={17} />
              Appeler
            </a>
          )}
          {single && (
            <button type="button" onClick={() => onEdit(first)} className={SECONDARY_BUTTON}>
              <Pencil size={17} />
              Modifier
            </button>
          )}
          <button type="button" onClick={() => onDelete(contacts)} className={SECONDARY_BUTTON}>
            <Trash2 size={17} />
            {single ? "Supprimer" : `Supprimer les ${contacts.length} fiches`}
          </button>
        </div>

        <label className="mt-6 flex items-center gap-3 text-sm">
          <span className="text-muted">Catégorie</span>
          <SelectMenu
            value={sameCategory ? first.categorie : ""}
            onChange={(e) => onCategorize(contacts, e.target.value as ContactCategory)}
            className="min-h-[42px] rounded-[9px] border bg-surface px-3 text-sm"
          >
            {!sameCategory && (
              <option value="" disabled>
                Plusieurs
              </option>
            )}
            {Object.entries(contactCategories).map(([key, { label }]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </SelectMenu>
        </label>

        <div className="mt-5 border-t">
          {single
            ? fields(first)
            : contacts.map((contact) => (
                <div key={contact.id} className="flex items-start border-b">
                  <div className="min-w-0 flex-1">{fields(contact)}</div>
                  <div className="flex flex-none py-1.5">
                    <button
                      type="button"
                      title="Modifier"
                      aria-label={`Modifier la fiche ${contact.email}`}
                      onClick={() => onEdit(contact)}
                      className={ICON_BUTTON}
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      type="button"
                      title="Supprimer"
                      aria-label={`Supprimer la fiche ${contact.email}`}
                      onClick={() => onDelete([contact])}
                      className={ICON_BUTTON}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))}
        </div>
      </div>
    </div>
  );
}
