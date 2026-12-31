import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { ApiError } from "./apiAuth";

/**
 * Autorise les serveurs locaux, les certificats invalides et les connexions
 * sans TLS. À réserver au développement (serveur de test local).
 */
export function insecureMailAllowed(): boolean {
  return process.env.MAIL_ALLOW_INSECURE === "true";
}

const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  blocked.addSubnet(net, prefix, "ipv4");
}
// Seul l'unicast global (2000::/3) est public en IPv6.
const publicV6 = new BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");

export function isPublicAddress(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) return !blocked.check(ip, "ipv4");
  if (version === 6) return publicV6.check(ip, "ipv6");
  return false;
}

/**
 * Résout un serveur de messagerie et refuse les adresses privées, pour qu'un
 * compte ne puisse pas servir à sonder le réseau interne (SSRF). On renvoie
 * l'IP vérifiée : c'est elle qui doit être utilisée pour la connexion.
 */
export async function resolveMailHost(
  host: string
): Promise<{ address: string; servername?: string }> {
  const name = host.trim();
  if (!name) throw new ApiError("Serveur de messagerie non renseigné", 400);
  let addresses;
  try {
    addresses = await lookup(name, { all: true });
  } catch {
    throw new ApiError(`Serveur introuvable : ${name}`, 400);
  }
  const usable = insecureMailAllowed()
    ? addresses
    : addresses.filter((a) => isPublicAddress(a.address));
  const chosen = usable.find((a) => a.family === 4) ?? usable[0];
  if (!chosen) throw new ApiError(`Serveur non autorisé : ${name}`, 400);
  return {
    address: chosen.address,
    servername: isIP(name) ? undefined : name,
  };
}

/** Traduit une erreur IMAP/SMTP en message utile, sans fuite de détail. */
export function describeMailError(error: unknown, protocol: string): ApiError {
  if (error instanceof ApiError) return error;
  const e = (error ?? {}) as {
    code?: string;
    message?: string;
    authenticationFailed?: boolean;
    responseText?: string;
    response?: string;
  };
  const text = `${e.code ?? ""} ${e.message ?? ""}`;
  if (e.authenticationFailed || e.code === "EAUTH") {
    return new ApiError(
      `${protocol} : identifiants refusés par le serveur. Vérifiez l'adresse et le mot de passe.`,
      502
    );
  }
  if (/altname/i.test(text)) {
    return new ApiError(
      `${protocol} : le certificat du serveur ne correspond pas au nom saisi. Utilisez le nom exact donné par votre hébergeur (chez IONOS : ${protocol.toLowerCase()}.ionos.fr).`,
      502
    );
  }
  if (/wrong version number|packet length too long/i.test(text)) {
    return new ApiError(
      `${protocol} : le port et l'option SSL ne vont pas ensemble. Activez SSL pour le port 465 ou 993, désactivez-le pour 587 ou 143.`,
      502
    );
  }
  if (/cert|self.signed|TLS|SSL|STARTTLS/i.test(text)) {
    return new ApiError(
      `${protocol} : connexion sécurisée impossible (certificat ou TLS). Vérifiez le nom du serveur, le port et l'option SSL.`,
      502
    );
  }
  if (/TIMEOUT|ETIMEDOUT|Greeting never|ECONN|EHOST|ENET|ESOCKET|NoConnection|closed/i.test(text)) {
    return new ApiError(
      `${protocol} : serveur injoignable. Vérifiez le nom du serveur et le port.`,
      502
    );
  }
  const detail = e.responseText || e.response || e.message || "erreur inconnue";
  return new ApiError(`${protocol} : ${String(detail).slice(0, 200)}`, 502);
}
