import { ImapFlow } from "imapflow";
import nodemailer from "nodemailer";
import { adminDb } from "@/config/firebase-admin";
import { ApiError } from "./apiAuth";
import {
  decryptPassword,
  encryptPassword,
  hasServerKey,
  isLegacyCiphertext,
} from "./crypto";
import { directTls } from "./mailPorts";
import {
  describeMailError,
  insecureMailAllowed,
  resolveMailHost,
} from "./netGuard";

/** Paramètres de connexion d'un compte, mot de passe en clair (serveur). */
export interface MailCredentials {
  email: string;
  password: string;
  imapServer: string;
  imapPort: number;
  imapSecure: boolean;
  smtpServer: string;
  smtpPort: number;
  smtpSecure: boolean;
}

export interface OwnedAccount extends MailCredentials {
  id: string;
  userId: string;
  displayName: string;
  blockedSenders: string[];
}

/** Charge un compte appartenant à `uid` (404 sinon) et déchiffre son mot de passe. */
export async function loadOwnedAccount(
  accountId: unknown,
  uid: string
): Promise<OwnedAccount> {
  if (typeof accountId !== "string" || !accountId || accountId.includes("/")) {
    throw new ApiError("accountId est requis", 400);
  }
  const ref = adminDb.collection("mailAccounts").doc(accountId);
  const data = (await ref.get()).data();
  if (!data || data.userId !== uid) throw new ApiError("Compte introuvable", 404);
  if (!data.email || !data.password) {
    throw new ApiError("Configuration du compte incomplète", 400);
  }

  const password = decryptPassword(data.password);
  if (isLegacyCiphertext(data.password) && hasServerKey()) {
    // Migration transparente vers la clé serveur.
    await ref.update({ password: encryptPassword(password) });
  }

  return {
    id: accountId,
    userId: uid,
    email: data.email,
    displayName: data.displayName || data.email,
    password,
    imapServer: data.imapServer || "imap.ionos.fr",
    imapPort: Number(data.imapPort) || 993,
    imapSecure: data.imapSecure !== false,
    smtpServer: data.smtpServer || "",
    smtpPort: Number(data.smtpPort) || 587,
    smtpSecure: Boolean(data.smtpSecure),
    blockedSenders: Array.isArray(data.blockedSenders)
      ? data.blockedSenders.map((s: unknown) => String(s).toLowerCase())
      : [],
  };
}

/** Le serveur a coupé une session déjà ouverte : une nouvelle tentative a un sens. */
export class ConnectionLostError extends ApiError {}

/** Ouvre une session IMAP, exécute `fn` puis referme toujours la connexion. */
export async function withImap<T>(
  account: MailCredentials,
  fn: (client: ImapFlow) => Promise<T>
): Promise<T> {
  const { address, servername } = await resolveMailHost(account.imapServer);
  const insecure = insecureMailAllowed();
  const secure = directTls(account.imapPort, account.imapSecure);
  const client = new ImapFlow({
    host: address,
    port: account.imapPort,
    secure,
    // Sans SSL direct, STARTTLS est obligatoire : jamais de mot de passe en clair.
    doSTARTTLS: secure || insecure ? undefined : true,
    servername,
    tls: { rejectUnauthorized: !insecure, minVersion: "TLSv1.2" },
    auth: { user: account.email, pass: account.password },
    logger: false,
    disableAutoIdle: true,
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 45000,
  });
  // Sans écouteur, une coupure réseau ferait tomber le processus.
  let cause = "";
  client.on("error", (error: Error & { code?: string }) => {
    cause = `${error.code ?? ""} ${error.message}`.trim();
  });
  try {
    await client.connect();
  } catch (error) {
    client.close();
    throw describeMailError(error, "IMAP");
  }
  try {
    return await fn(client);
  } catch (error) {
    if (!(error instanceof ApiError)) {
      console.error(
        "Erreur pendant la session IMAP:",
        error instanceof Error ? error.stack ?? error.message : error
      );
      if (!client.usable) {
        const { reason } = error as { reason?: string };
        console.error("Coupure IMAP, motif :", reason || cause || "fermée sans explication");
        throw new ConnectionLostError(describeMailError(error, "IMAP").message, 502);
      }
    }
    throw describeMailError(error, "IMAP");
  } finally {
    await client.logout().catch(() => client.close());
  }
}

export async function createSmtpTransport(account: MailCredentials) {
  const { address, servername } = await resolveMailHost(account.smtpServer);
  const insecure = insecureMailAllowed();
  const secure = directTls(account.smtpPort, account.smtpSecure);
  return nodemailer.createTransport({
    host: address,
    port: account.smtpPort,
    secure,
    requireTLS: !secure && !insecure,
    auth: { user: account.email, pass: account.password },
    tls: { servername, rejectUnauthorized: !insecure, minVersion: "TLSv1.2" },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 60000,
  });
}
