import type { MailMessage } from "@/types/mail";
import { saveBlob } from "@/lib/download";
import { apiFetch } from "./apiClient";
import { addressLabel } from "./compose";
import { buildMailDocument } from "./mailHtml";
import { escapeHtml, plainTextToHtml } from "./text";

/** Source brute du message, relue sur le serveur de messagerie. */
export async function fetchSource(message: MailMessage): Promise<Blob> {
  const res = await apiFetch(
    `/api/mail/messages/source?messageId=${encodeURIComponent(message.id)}`
  );
  return res.blob();
}

/** Télécharge le message d'origine (.eml), pièces jointes comprises. */
export async function downloadEml(message: MailMessage): Promise<void> {
  const name =
    message.subject
      .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_")
      .trim()
      .slice(0, 60) || "message";
  saveBlob(await fetchSource(message), `${name}.eml`);
}

/** Ouvre une fenêtre d'impression : en-têtes puis corps nettoyé. */
export function printMessage(message: MailMessage): void {
  const w = window.open("", "_blank", "width=820,height=640");
  if (!w) return;
  const row = (label: string, value: string) =>
    value ? `<div><strong>${label} :</strong> ${escapeHtml(value)}</div>` : "";
  const list = (l?: MailMessage["to"]) => (l ?? []).map(addressLabel).join(", ");
  const header = `<div style="font:13px Arial,sans-serif;color:#111;border-bottom:1px solid #ddd;padding-bottom:10px;margin-bottom:14px"><div style="font-size:18px;font-weight:bold;margin-bottom:8px">${escapeHtml(
    message.subject || "(sans objet)"
  )}</div>${row("De", addressLabel(message.from))}${row("À", list(message.to))}${row(
    "Cc",
    list(message.cc)
  )}${row("Date", message.timestamp.toLocaleString("fr-FR"))}</div>`;
  const body =
    message.contentHtml || plainTextToHtml(message.contentText || "(message vide)");
  w.document.write(buildMailDocument(body, { remoteImages: false, header }));
  w.document.title = message.subject || "Message";
  w.document.close();
  w.focus();
  // Laisse le temps de mettre en page avant l'impression.
  setTimeout(() => w.print(), 300);
}
