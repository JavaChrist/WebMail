/** Non lu : noir et gras (blanc en thème sombre). Lu : gris et normal. */
export function readStyle(read: boolean, isDarkMode: boolean): string {
  if (read) return `font-normal ${isDarkMode ? "text-gray-400" : "text-gray-500"}`;
  return `font-bold ${isDarkMode ? "text-white" : "text-black"}`;
}
