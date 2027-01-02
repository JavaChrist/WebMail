"use client";

import { useState } from "react";
import BirthdayField from "./BirthdayField";
import Modal from "@/components/Modal";
import SelectMenu from "@/components/SelectMenu";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "@/components/settings/ui";
import { useUnsavedWork } from "@/hooks/useUnsavedWork";
import { contactCategories, type Contact, type ContactCategory } from "@/types/contact";

const INPUT =
  "min-h-[44px] w-full rounded-[9px] border bg-surface px-3 text-base font-normal text-ink sm:text-sm";
const LABEL = "flex min-w-0 flex-col gap-1.5 text-[13px] font-semibold";

/** Création ou modification d'une fiche. Monté seulement quand il est ouvert. */
export default function ContactModal({
  contact: initial,
  onClose,
  onSave,
}: {
  contact?: Contact;
  onClose: () => void;
  /** Rend `false` si l'enregistrement échoue : la saisie reste alors ouverte. */
  onSave: (contact: Contact) => Promise<boolean>;
}) {
  const [contact, setContact] = useState<Contact>(
    initial ?? {
      nom: "",
      prenom: "",
      email: "",
      telephone: "",
      entreprise: "",
      adresse: "",
      codePostal: "",
      ville: "",
      notes: "",
      anniversaire: "",
      categorie: "personal",
    }
  );
  const [saving, setSaving] = useState(false);
  useUnsavedWork(true);

  const field = (
    name: Exclude<keyof Contact, "id" | "userId" | "categorie" | "anniversaire">,
    label: string,
    props: React.ComponentPropsWithoutRef<"input"> = {},
    wrap = ""
  ) => (
    <label className={`${LABEL} ${wrap}`}>
      {label}
      <input
        type="text"
        autoComplete="off"
        {...props}
        value={contact[name] ?? ""}
        onChange={(e) => setContact({ ...contact, [name]: e.target.value })}
        className={INPUT}
      />
    </label>
  );

  return (
    <Modal
      title={initial ? "Modifier le contact" : "Nouveau contact"}
      width="sm:max-w-xl"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={SECONDARY_BUTTON}>
            Annuler
          </button>
          <button
            type="submit"
            form="contact-form"
            disabled={saving}
            className={PRIMARY_BUTTON}
          >
            {initial ? "Enregistrer" : "Créer le contact"}
          </button>
        </>
      }
    >
      <form
        id="contact-form"
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          if (!(await onSave(contact))) setSaving(false);
        }}
        className="grid grid-cols-1 gap-4 sm:grid-cols-6"
      >
        {field("prenom", "Prénom", { autoFocus: !initial }, "sm:col-span-3")}
        {field("nom", "Nom", { required: !contact.prenom }, "sm:col-span-3")}
        {field("email", "Email", { type: "email" }, "sm:col-span-3")}
        {field("telephone", "Téléphone", { type: "tel" }, "sm:col-span-3")}
        {field("entreprise", "Entreprise", {}, "sm:col-span-3")}
        <label className={`${LABEL} sm:col-span-3`}>
          Catégorie
          <SelectMenu
            value={contact.categorie}
            onChange={(e) =>
              setContact({ ...contact, categorie: e.target.value as ContactCategory })
            }
            className={INPUT}
            wrapClassName="w-full"
          >
            {Object.entries(contactCategories).map(([key, { label }]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </SelectMenu>
        </label>
        <BirthdayField
          value={contact.anniversaire}
          onChange={(anniversaire) => setContact((c) => ({ ...c, anniversaire }))}
          inputClass={INPUT}
          className="sm:col-span-6"
        />
        {field("adresse", "Adresse", {}, "sm:col-span-6")}
        {field("codePostal", "Code postal", {}, "sm:col-span-2")}
        {field("ville", "Ville", {}, "sm:col-span-4")}
        <label className={`${LABEL} sm:col-span-6`}>
          Notes
          <textarea
            value={contact.notes ?? ""}
            onChange={(e) => setContact({ ...contact, notes: e.target.value })}
            rows={3}
            className={`${INPUT} py-2.5`}
          />
        </label>
      </form>
    </Modal>
  );
}
