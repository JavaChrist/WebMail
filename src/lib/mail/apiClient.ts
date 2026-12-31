import { auth } from "@/config/firebase";

/** Appelle une API de l'application avec le jeton de l'utilisateur connecté. */
export async function apiFetch(
  path: string,
  init: { method?: string; json?: unknown } = {}
): Promise<Response> {
  const user = auth.currentUser;
  if (!user) throw new Error("Vous devez être connecté");
  const token = await user.getIdToken();
  const response = await fetch(path, {
    method: init.method ?? (init.json === undefined ? "GET" : "POST"),
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.json === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: init.json === undefined ? undefined : JSON.stringify(init.json),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(
      body?.error ??
        (response.status === 413
          ? "Message trop volumineux pour le serveur"
          : `Erreur du serveur (${response.status})`)
    );
  }
  return response;
}

export async function apiJson<T>(path: string, json: unknown): Promise<T> {
  return (await apiFetch(path, { json })).json();
}

/** Identifiant de l'utilisateur : chaque requête Firestore doit filtrer dessus. */
export function currentUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error("Vous devez être connecté");
  return uid;
}
