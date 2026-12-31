import { NextResponse } from "next/server";
import { adminAuth } from "@/config/firebase-admin";

/** Erreur dont le message peut être montré à l'utilisateur. */
export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/**
 * Liste blanche facultative : `ALLOWED_EMAILS=a@x.fr,b@y.fr`. Si elle est
 * définie, seules ces adresses peuvent utiliser les API (IMAP, SMTP, IA).
 */
export function isAllowed(email?: string): boolean {
  const allowed = (process.env.ALLOWED_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowed.length === 0 || (!!email && allowed.includes(email.toLowerCase()));
}

export async function verifyRequest(request: Request): Promise<{ uid: string }> {
  const header = request.headers.get("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) throw new ApiError("Authentification requise", 401);

  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(token);
  } catch {
    throw new ApiError("Token invalide ou expiré", 401);
  }
  if (!isAllowed(decoded.email)) {
    throw new ApiError("Ce compte n'est pas autorisé sur cette application", 403);
  }
  return { uid: decoded.uid };
}

/** Lit le corps JSON d'une requête (400 si invalide). */
export async function readJson(
  request: Request
): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch {
    /* corps absent ou invalide */
  }
  throw new ApiError("Requête invalide", 400);
}

/** Réponse d'erreur uniforme : jamais de détail interne non prévu. */
export function errorResponse(error: unknown, label: string): NextResponse {
  if (error instanceof ApiError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error(`${label}:`, error instanceof Error ? error.message : error);
  return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
}
