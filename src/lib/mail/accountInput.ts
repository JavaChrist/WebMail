import { ApiError } from "./apiAuth";
import type { MailCredentials } from "./accountAccess";
import { directTls } from "./mailPorts";
import { isValidEmail } from "./text";

function str(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  if (value.length > max) throw new ApiError("Valeur trop longue");
  return value.trim();
}

function port(value: unknown, label: string): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 65535) {
    throw new ApiError(`Port ${label} invalide`);
  }
  return n;
}

/** Valide les paramètres de connexion reçus du formulaire de compte. */
export function readCredentials(
  body: Record<string, unknown>
): MailCredentials {
  const email = str(body.email, 320);
  if (!isValidEmail(email)) throw new ApiError("Adresse email invalide");
  const imapServer = str(body.imapServer, 253);
  const smtpServer = str(body.smtpServer, 253);
  if (!imapServer || !smtpServer) {
    throw new ApiError("Serveurs IMAP et SMTP requis");
  }
  const imapPort = port(body.imapPort, "IMAP");
  const smtpPort = port(body.smtpPort, "SMTP");
  return {
    email,
    // Le mot de passe n'est jamais rogné : une espace peut en faire partie.
    password: typeof body.password === "string" ? body.password : "",
    imapServer,
    imapPort,
    imapSecure: directTls(imapPort, Boolean(body.imapSecure)),
    smtpServer,
    smtpPort,
    smtpSecure: directTls(smtpPort, Boolean(body.smtpSecure)),
  };
}
