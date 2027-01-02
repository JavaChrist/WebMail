"use client";

import { Download, Upload } from "lucide-react";
import { useSettings } from "@/context/SettingsContext";
import { exportContacts, importContacts, listContacts } from "@/lib/contacts";
import type { SectionProps } from "./sections";
import { Card, Radios, SECONDARY_BUTTON, Toggle } from "./ui";

export default function ContactsSection({ showToast }: SectionProps) {
  const { settings, update } = useSettings();
  const contacts = settings.contacts;

  const run = async (action: () => Promise<string>, failure: string) => {
    try {
      showToast(await action());
    } catch (error) {
      showToast(error instanceof Error ? error.message : failure, "error");
    }
  };

  return (
    <>
      <Card title="Noms et adresses" description="Format des noms et cartes" open>
        <Radios
          title="Affichage des noms"
          value={contacts.nameFormat}
          choices={[
            { value: "first", label: "Prénom Nom" },
            { value: "last", label: "Nom Prénom" },
            { value: "lastComma", label: "Nom, Prénom" },
          ]}
          onChange={(value) => update("contacts", { nameFormat: value })}
        />
        <Radios
          title="Ouvrir les adresses postales avec"
          value={contacts.maps}
          choices={[
            { value: "google", label: "Google Maps" },
            { value: "osm", label: "OpenStreetMap" },
            { value: "none", label: "Aucun lien" },
          ]}
          onChange={(value) => update("contacts", { maps: value })}
        />
      </Card>

      <Card title="Ajout automatique" description="Enregistrer vos correspondants">
        <Toggle
          label="Ajouter les personnes à qui j'écris"
          checked={contacts.autoAdd}
          onChange={(value) => update("contacts", { autoAdd: value })}
        />
      </Card>

      <Card title="Import et export" description="Fichiers vCard (.vcf)">
        <div className="flex flex-wrap gap-3">
          <label className={SECONDARY_BUTTON}>
            <Upload size={17} />
            Importer
            <input
              type="file"
              accept=".vcf"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                run(async () => {
                  const { added, skipped, birthdays } = await importContacts(file);
                  return `${added} contact(s) importé(s)${
                    skipped ? `, ${skipped} déjà présent(s)` : ""
                  }${birthdays ? `, ${birthdays} anniversaire(s) ajouté(s)` : ""}`;
                }, "Erreur lors de l'import");
              }}
            />
          </label>
          <button
            type="button"
            className={SECONDARY_BUTTON}
            onClick={() =>
              run(async () => {
                const list = await listContacts();
                if (!list.length) throw new Error("Aucun contact à exporter");
                exportContacts(list);
                return `${list.length} contact(s) exporté(s)`;
              }, "Erreur lors de l'export")
            }
          >
            <Download size={17} />
            Exporter
          </button>
        </div>
      </Card>
    </>
  );
}
