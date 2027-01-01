"use client";

import { Bot } from "lucide-react";
import { RIGHTS, type Connection } from "@/lib/connector/rights";
import CopyField from "./CopyField";
import type { SectionProps } from "./sections";
import { Card, Group, LINK_BUTTON, Row, Rows } from "./ui";
import type { Assistants } from "./useAssistants";

const GUIDES = [
  { name: "Claude", href: "https://claude.ai/customize/connectors", steps: "Ajouter un connecteur personnalisé, puis coller l'adresse." },
  { name: "ChatGPT", href: "https://chatgpt.com/plugins", steps: "Bouton +, « Add custom MCP server », coller l'adresse et choisir OAuth. Sur ordinateur seulement." },
];

const day = (time: number) =>
  new Date(time).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

export function describe({ kind, rights, createdAt, lastUsedAt }: Connection): string {
  const access = RIGHTS.filter((r) => rights.includes(r.id)).map((r) => r.label);
  const since = `Connecté le ${day(createdAt)}, ${
    lastUsedAt ? `utilisé le ${day(lastUsedAt)}` : "pas encore utilisé"
  }.`;
  // Les droits d'un assistant personnel sont affichés juste en dessous.
  return kind === "oauth" ? `${access.join(", ")}. ${since}` : since;
}

/** Connexion de WebMail à Claude et ChatGPT, et coupure de leurs accès. */
export default function ConnectorCard({
  showToast,
  connections,
  address,
  disconnect,
}: Pick<SectionProps, "showToast"> & Assistants) {
  const mine = connections?.filter((c) => c.kind === "oauth");

  return (
    <Card
      title="Claude et ChatGPT"
      description="Leur ouvrir vos emails, votre agenda et vos contacts"
    >
      <Group
        title="Adresse du connecteur"
        hint="À donner à l'assistant ; il vous ramène ici pour demander votre accord"
      >
        <CopyField value={address} label="Adresse" showToast={showToast} />
        <ul className="flex flex-col gap-1 text-[13px] text-muted">
          {GUIDES.map(({ name, href, steps }) => (
            <li key={name}>
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-accent-text underline"
              >
                {name}
              </a>
              {" : "}
              {steps}
            </li>
          ))}
        </ul>
      </Group>
      <Group title="Assistants connectés">
        {mine?.length ? (
          <Rows>
            {mine.map((c) => (
              <Row key={c.id} icon={<Bot size={19} />} title={c.name} detail={describe(c)}>
                <button type="button" className={LINK_BUTTON} onClick={() => disconnect(c)}>
                  Déconnecter
                </button>
              </Row>
            ))}
          </Rows>
        ) : (
          <p className="text-[13px] text-muted">
            {mine ? "Aucun assistant connecté." : "Lecture en cours…"}
          </p>
        )}
      </Group>
      <p className="text-[13px] text-muted">
        Ces assistants préparent des brouillons, que vous relisez et envoyez vous-même. Ce
        qu&apos;ils lisent pour vous répondre est transmis à leur éditeur.
      </p>
    </Card>
  );
}
