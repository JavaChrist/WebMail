/** Applications de WebMail, dans l'ordre proposé au départ. */
export const APP_PATHS = ["/email", "/calendar", "/tasks", "/contacts", "/app"] as const;
export type AppPath = (typeof APP_PATHS)[number];

export function readHiddenApps(value: unknown): AppPath[] | undefined {
  return Array.isArray(value) ? APP_PATHS.filter((path) => value.includes(path)) : undefined;
}

/** Ordre enregistré ; une application qui n'y figure pas encore se place à la fin. */
export function readAppOrder(value: unknown): AppPath[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const known = value.filter((path): path is AppPath => APP_PATHS.includes(path));
  return Array.from(new Set([...known, ...APP_PATHS]));
}

export function moveApp(order: AppPath[], path: AppPath, step: 1 | -1): AppPath[] {
  const at = order.indexOf(path);
  const other = order[at + step];
  if (at < 0 || !other) return order;
  return order.map((p) => (p === path ? other : p === other ? path : p));
}
