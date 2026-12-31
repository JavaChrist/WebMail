/** Non lu : noir et gras (blanc en thème sombre). Lu : gris et normal. */
export function readStyle(read: boolean): string {
  return read ? "font-normal text-muted" : "font-bold text-black dark:text-white";
}
