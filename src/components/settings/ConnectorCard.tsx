"use client";

import { useEffect, useState } from "react";
import { Bot, Copy } from "lucide-react";
import { RIGHTS, type Connection } from "@/lib/connector/rights";
import { askConfirm } from "@/lib/dialogs";
import { apiFetch, apiJson } from "@/lib/mail/apiClient";
import type { SectionProps } from "./sections";
import { Card, Group, LINK_BUTTON, Row, Rows, SECONDARY_BUTTON } from "./ui";

const GUIDES = [
  { name: "Claude", href: "https://claude.ai/customize/connectors", steps: "Ajouter un connecteur personnalisé, puis coller l'adresse." },
  { name: "ChatGPT", href: "https://chatgpt.com/plugins", steps: "Bouton +, « Add custom MCP server », coller l'adresse et choisir OAuth. Sur ordinateur seulement." },
];

const day = (time: number) =>
  new Date(time).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

function describe({ rights, createdAt, lastUsedAt }: Connection): string {
  const access = RIGHTS.filter((r) => rights.includes(r.id)).map((r) => r.label);
  return `${access.join(", ")}. Connecté le ${day(createdAt)}, ${
    lastUsedAt ? `utilisé le ${day(lastUsedAt)}` : "pas encore utilisé"
  }.`;
}

/** Connexion de WebMail à Claude et ChatGPT, et coupure de leurs accès. */
export default function ConnectorCard({ showToast }: Pick<SectionProps, "showToast">) {
  const [connections, setConnections] = useState<Connection[] | null>(null);
  const [address, setAddress] = useState("");

  useEffect(() => {
    let cancelled = false;
    setAddress(`${window.location.origin}/mcp`);
    apiFetch("/api/connector/grants")
      .then((res) => res.json())
      .then((body) => {
        if (!cancelled) setConnections(body.connections);
      })
      .catch(() => {
        if (!cancelled) showToast("Les assistants connectés n'ont pas pu être lus", "error");
      });
    return () => {
      cancelled = true;
    };
  }, [showToast]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      showToast("Adresse copiée");
    } catch {
      showToast("Copie impossible : sélectionnez l'adresse", "error");
    }
  };

  const remove = async ({ id, name }: Connection) => {
    const ok = await askConfirm({
      title: `Déconnecter ${name} ?`,
      message: `${name} n'aura plus accès à vos emails, votre agenda et vos contacts.`,
      confirmLabel: "Déconnecter",
      destructive: true,
    });
    if (!ok) return;
    try {
      const body = await apiJson<{ connections: Connection[] }>("/api/connector/grants", {
        remove: id,
      });
      setConnections(body.connections);
      showToast(`${name} est déconnecté`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Une erreur est survenue", "error");
    }
  };

  return (
    <Card
      title="Claude et ChatGPT"
      description="Leur ouvrir vos emails, votre agenda et vos contacts"
    >
      <Group
        title="Adresse du connecteur"
        hint="À donner à l'assistant ; il vous ramène ici pour demander votre accord"
      >
        <div className="flex flex-wrap items-center gap-2">
          <code className="min-w-0 select-all break-all rounded-[9px] bg-subtle px-3 py-2.5 text-sm">
            {address}
          </code>
          <button type="button" onClick={copy} className={SECONDARY_BUTTON}>
            <Copy size={17} />
            Copier
          </button>
        </div>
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
        {connections?.length ? (
          <Rows>
            {connections.map((c) => (
              <Row key={c.id} icon={<Bot size={19} />} title={c.name} detail={describe(c)}>
                <button type="button" className={LINK_BUTTON} onClick={() => remove(c)}>
                  Déconnecter
                </button>
              </Row>
            ))}
          </Rows>
        ) : (
          <p className="text-[13px] text-muted">
            {connections ? "Aucun assistant connecté." : "Lecture en cours…"}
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
