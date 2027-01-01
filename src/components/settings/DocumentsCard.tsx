"use client";

import { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import type { CommercialDocument } from "@/lib/connector/documents";
import { useUnsavedWork } from "@/hooks/useUnsavedWork";
import { askConfirm } from "@/lib/dialogs";
import { apiFetch, apiJson } from "@/lib/mail/apiClient";
import type { SectionProps } from "./sections";
import { Card, FIELD, Group, LINK_BUTTON, PRIMARY_BUTTON, Row, Rows } from "./ui";

interface Answer {
  documents: CommercialDocument[];
}

const EMPTY = { title: "", subject: "", message: "", validFrom: "", validUntil: "" };

const toBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("Fichier illisible"));
    reader.readAsDataURL(file);
  });

const day = (iso: string) => iso.split("-").reverse().join("/");
const dates = ({ validFrom, validUntil }: CommercialDocument) =>
  [validFrom && `à partir du ${day(validFrom)}`, validUntil && `jusqu'au ${day(validUntil)}`]
    .filter(Boolean)
    .join(" ");

/** Brochures que l'assistant du téléphone peut envoyer, une fois approuvées. */
export default function DocumentsCard({ showToast }: Pick<SectionProps, "showToast">) {
  const [documents, setDocuments] = useState<CommercialDocument[] | null>(null);
  const [form, setForm] = useState<typeof EMPTY & { id?: string }>(EMPTY);
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [busy, setBusy] = useState(false);
  useUnsavedWork(Boolean(file || form.title || form.subject || form.message));

  useEffect(() => {
    let cancelled = false;
    apiFetch("/api/connector/documents")
      .then((res) => res.json())
      .then((body: Answer) => {
        if (!cancelled) setDocuments(body.documents);
      })
      .catch(() => {
        if (!cancelled) showToast("Les documents n'ont pas pu être lus", "error");
      });
    return () => {
      cancelled = true;
    };
  }, [showToast]);

  const change = async (body: () => Promise<unknown>) => {
    setBusy(true);
    try {
      const answer = await apiJson<Answer>("/api/connector/documents", await body());
      setDocuments(answer.documents);
      return true;
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Une erreur est survenue", "error");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setForm(EMPTY);
    setFile(null);
    setFileKey((k) => k + 1);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const done = await change(async () => ({
      save: { ...form, ...(file && { file: { name: file.name, base64: await toBase64(file) } }) },
    }));
    if (!done) return;
    reset();
    showToast("Document enregistré : approuvez-le pour permettre son envoi");
  };

  const approve = async (d: CommercialDocument) => {
    const ok =
      d.approved ||
      (await askConfirm({
        title: `Approuver « ${d.title} » ?`,
        message: `Votre assistant pourra envoyer ${d.filename} (version ${d.version}) à tout appelant qui le demande. N'approuvez ni devis, ni contrat, ni document confidentiel.`,
        confirmLabel: "Approuver",
      }));
    if (ok) {
      await change(async () => ({ id: d.id, version: d.version, approved: !d.approved }));
    }
  };

  const remove = async (d: CommercialDocument) => {
    const ok = await askConfirm({
      title: `Supprimer « ${d.title} » ?`,
      message: "Toutes ses versions seront supprimées.",
      confirmLabel: "Supprimer",
      destructive: true,
    });
    if (ok) await change(async () => ({ remove: d.id }));
  };

  const field = (name: "title" | "subject", label: string) => (
    <input
      value={form[name]}
      onChange={(e) => setForm({ ...form, [name]: e.target.value })}
      maxLength={200}
      required
      placeholder={label}
      aria-label={label}
      className={FIELD}
    />
  );
  const date = (name: "validFrom" | "validUntil", label: string) => (
    <label className="flex flex-[1_1_160px] flex-col gap-1.5 text-sm font-semibold">
      {label}
      <input
        type="date"
        value={form[name]}
        onChange={(e) => setForm({ ...form, [name]: e.target.value })}
        className={FIELD}
      />
    </label>
  );

  return (
    <Card
      title="Documents commerciaux"
      description="Brochures que l'assistant du téléphone peut envoyer à un appelant"
    >
      {documents?.length ? (
        <Rows>
          {documents.map((d) => (
            <Row
              key={d.id}
              icon={<FileText size={19} />}
              title={d.title}
              detail={[
                d.approved ? "Approuvé" : "À approuver",
                `version ${d.version}`,
                d.filename,
                dates(d),
              ]
                .filter(Boolean)
                .join(", ")}
            >
              <button type="button" disabled={busy} className={LINK_BUTTON} onClick={() => approve(d)}>
                {d.approved ? "Retirer l'accord" : "Approuver"}
              </button>
              <button
                type="button"
                disabled={busy}
                className={LINK_BUTTON}
                onClick={() => {
                  const { id, title, subject, message, validFrom, validUntil } = d;
                  setForm({ id, title, subject, message, validFrom, validUntil });
                }}
              >
                Modifier
              </button>
              <button type="button" disabled={busy} className={LINK_BUTTON} onClick={() => remove(d)}>
                Supprimer
              </button>
            </Row>
          ))}
        </Rows>
      ) : (
        <p className="text-[13px] text-muted">
          {documents ? "Aucun document." : "Lecture en cours…"}
        </p>
      )}
      <form onSubmit={save} className="flex flex-col gap-4">
        <Group
          title={form.id ? "Nouvelle version" : "Ajouter un document"}
          hint="PDF de 3 Mo au plus. Chaque modification est à approuver de nouveau."
        >
          {field("title", "Titre, pour l'assistant")}
          {field("subject", "Objet de l'email")}
          <textarea
            value={form.message}
            onChange={(e) => setForm({ ...form, message: e.target.value })}
            maxLength={5000}
            required
            rows={5}
            placeholder="Texte de l'email, après « Bonjour »"
            aria-label="Texte de l'email"
            className={`${FIELD} py-2.5`}
          />
          <div className="flex flex-wrap gap-3">
            {date("validFrom", "Valable à partir du")}
            {date("validUntil", "Valable jusqu'au")}
          </div>
          <input
            key={fileKey}
            type="file"
            accept="application/pdf"
            required={!form.id}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            aria-label="Fichier PDF"
            className="text-sm"
          />
        </Group>
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={busy} className={PRIMARY_BUTTON}>
            Enregistrer
          </button>
          {form.id && (
            <button type="button" className={LINK_BUTTON} onClick={reset}>
              Annuler
            </button>
          )}
        </div>
      </form>
    </Card>
  );
}
