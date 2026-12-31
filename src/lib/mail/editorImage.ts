const MAX_WIDTH = 640;
/** Longueur visée du texte `data:` : une signature part avec chaque message. */
const MAX_CHARS = 160_000;

const readUrl = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

/** Prépare une image pour le corps d'un message : réduite et intégrée. */
export async function prepareImage(file: Blob): Promise<{ url: string; width: number }> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("Cette image n'est pas lisible");
  });
  // Déjà légère : gardée telle quelle, un GIF reste animé.
  if (/^image\/(png|jpeg|gif|webp)$/.test(file.type) && bitmap.width <= MAX_WIDTH) {
    const url = await readUrl(file);
    if (url.length <= MAX_CHARS) return { url, width: bitmap.width };
  }
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Cette image n'est pas lisible");
  for (let width = Math.min(MAX_WIDTH, bitmap.width); ; width = Math.round(width * 0.75)) {
    canvas.width = width;
    canvas.height = Math.max(1, Math.round((bitmap.height * width) / bitmap.width));
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const png = canvas.toDataURL("image/png");
    if (png.length <= MAX_CHARS || width < 40) return { url: png, width };
    if (file.type === "image/jpeg") {
      const jpeg = canvas.toDataURL("image/jpeg", 0.85);
      if (jpeg.length <= MAX_CHARS) return { url: jpeg, width };
    }
  }
}
