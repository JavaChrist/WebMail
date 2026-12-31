import { NextResponse } from "next/server";
import {
  createSmtpTransport,
  loadOwnedAccount,
  withImap,
} from "@/lib/mail/accountAccess";
import { readCredentials } from "@/lib/mail/accountInput";
import {
  ApiError,
  errorResponse,
  readJson,
  verifyRequest,
} from "@/lib/mail/apiAuth";
import { describeMailError } from "@/lib/mail/netGuard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Vérifie IMAP et SMTP avec les valeurs du formulaire, sans rien enregistrer. */
export async function POST(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    const body = await readJson(request);
    const credentials = readCredentials(body);
    if (!credentials.password) {
      if (!body.accountId) throw new ApiError("Mot de passe requis");
      const stored = await loadOwnedAccount(body.accountId, uid);
      credentials.password = stored.password;
    }

    const attempt = async (fn: () => Promise<unknown>, protocol: string) => {
      try {
        await fn();
        return null;
      } catch (error) {
        const { code, message } = (error ?? {}) as { code?: string; message?: string };
        // Le port et le motif technique suffisent au diagnostic : ni adresse ni mot de passe.
        const port = protocol === "SMTP" ? credentials.smtpPort : credentials.imapPort;
        const detail = code === "EAUTH" ? "" : String(message).replace(/\S+@\S+/g, "…").slice(0, 200);
        console.warn(`Test ${protocol} refusé (port ${port}) :`, code ?? "", detail);
        return describeMailError(error, protocol).message;
      }
    };
    const [imapError, smtpError] = await Promise.all([
      attempt(() => withImap(credentials, async () => undefined), "IMAP"),
      attempt(async () => {
        const transport = await createSmtpTransport(credentials);
        try {
          await transport.verify();
        } finally {
          transport.close();
        }
      }, "SMTP"),
    ]);
    return NextResponse.json({ ok: !imapError && !smtpError, imapError, smtpError });
  } catch (error) {
    return errorResponse(error, "Erreur de test de connexion");
  }
}
