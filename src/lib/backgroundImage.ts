import type { CustomImage } from "./theme";

const MAX_WIDTH = 1920;

/**
 * Réduit la photo choisie pour qu'elle tienne sur l'appareil, et mesure si
 * elle est sombre afin de choisir des textes clairs ou foncés.
 */
export async function prepareBackground(file: File): Promise<CustomImage> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("Cette image n'est pas lisible");
  });
  const scale = Math.min(1, MAX_WIDTH / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Cette image n'est pas lisible");
  // Fond blanc : le JPEG rendrait noires les zones transparentes.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL("image/jpeg", 0.8);

  context.drawImage(canvas, 0, 0, 16, 16);
  const { data } = context.getImageData(0, 0, 16, 16);
  let light = 0;
  for (let i = 0; i < data.length; i += 4) {
    light += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
  }
  return { url, dark: light / (data.length / 4) < 110 };
}
