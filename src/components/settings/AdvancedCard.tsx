"use client";

import { useState } from "react";
import { AtSign } from "lucide-react";
import { useSettings } from "@/context/SettingsContext";
import { isValidEmail } from "@/lib/mail/text";
import type { SectionProps } from "./sections";
import {
  Card,
  FIELD,
  Group,
  LINK_BUTTON,
  PRIMARY_BUTTON,
  Radios,
  SECONDARY_BUTTON,
  Toggle,
} from "./ui";

export default function AdvancedCard({ showToast }: Pick<SectionProps, "showToast">) {
  const { settings, update } = useSettings();
  const { alwaysBcc, deleteForever, forwardMode } = settings.mail;
  const [bcc, setBcc] = useState(alwaysBcc);

  const saveBcc = (e: React.FormEvent) => {
    e.preventDefault();
    const value = bcc.trim();
    if (value && !isValidEmail(value)) return showToast("Adresse invalide", "error");
    update("mail", { alwaysBcc: value });
    showToast(value ? "Copie cachée activée" : "Copie cachée retirée");
  };

  /** Le navigateur demande lui-même l'accord de l'utilisateur. */
  const register = () => {
    try {
      navigator.registerProtocolHandler(
        "mailto",
        `${window.location.origin}/email?mailto=%s`
      );
      showToast("Acceptez la demande de votre navigateur pour terminer");
    } catch {
      showToast("Ce navigateur ne le permet pas", "error");
    }
  };

  return (
    <Card title="Réglages avancés" description="Transfert, copie cachée, suppression, liens d'adresse">
      <Radios
        title="Transférer un message"
        value={forwardMode}
        choices={[
          { value: "inline", label: "Dans le corps du nouveau message" },
          { value: "attachment", label: "En pièce jointe, message complet (.eml)" },
        ]}
        onChange={(value) => update("mail", { forwardMode: value })}
      />
      <Group
        title="Toujours ajouter en copie cachée (Cci)"
        hint="L'adresse est ajoutée à chaque message et réponse ; vous pouvez l'enlever avant l'envoi."
      >
        <form onSubmit={saveBcc} className="flex flex-wrap items-center gap-2">
          <input
            type="email"
            value={bcc}
            onChange={(e) => setBcc(e.target.value)}
            aria-label="Adresse en copie cachée"
            placeholder="archives@exemple.fr"
            className={`${FIELD} min-w-0 max-w-[420px] flex-[1_1_220px]`}
          />
          <button type="submit" disabled={bcc.trim() === alwaysBcc} className={PRIMARY_BUTTON}>
            Enregistrer
          </button>
          {alwaysBcc && (
            <button
              type="button"
              className={LINK_BUTTON}
              onClick={() => {
                setBcc("");
                update("mail", { alwaysBcc: "" });
              }}
            >
              Retirer
            </button>
          )}
        </form>
      </Group>
      <Toggle
        label="Supprimer définitivement, sans passer par la corbeille (une confirmation est demandée)"
        checked={deleteForever}
        onChange={(value) => update("mail", { deleteForever: value })}
      />
      <Group
        title="Liens d'adresse"
        hint="Un clic sur une adresse email d'un site ouvrira un nouveau message ici. À faire sur chaque ordinateur."
      >
        <button type="button" onClick={register} className={SECONDARY_BUTTON}>
          <AtSign size={17} />
          Ouvrir ces liens avec WebMail
        </button>
      </Group>
    </Card>
  );
}
