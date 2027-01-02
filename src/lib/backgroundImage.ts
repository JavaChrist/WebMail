import type { CustomImage } from "./theme";

const MAX_WIDTH = 1920;
/** Le stockage de l'appareil plafonne autour de 5 millions de caractères. */
const MAX_LENGTH = 2_500_000;

/**
 * Réduit la photo choisie pour qu'elle tienne sur l'appareil, et mesure si
 * elle est sombre afin de choisir la couleur des titres posés dessus.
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
  let url = canvas.toDataURL("image/jpeg", 0.8);
  for (let quality = 0.6; url.length > MAX_LENGTH && quality > 0; quality -= 0.2) {
    url = canvas.toDataURL("image/jpeg", quality);
  }

  context.drawImage(canvas, 0, 0, 16, 16);
  const { data } = context.getImageData(0, 0, 16, 16);
  let light = 0;
  for (let i = 0; i < data.length; i += 4) {
    light += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
  }
  return { url, dark: light / (data.length / 4) < 110 };
}

/**
 * Adresse courte de l'image gardée en texte. Une variable CSS trop longue est
 * rejetée par le navigateur, et tout le fond de la page disparaît avec elle.
 */
export function toObjectUrl(dataUrl: string): string {
  const bytes = atob(dataUrl.slice(dataUrl.indexOf(",") + 1));
  const data = Uint8Array.from(bytes, (char) => char.charCodeAt(0));
  return URL.createObjectURL(new Blob([data], { type: "image/jpeg" }));
}

const PHOTO_SIZE = 192;

/** Photo de profil : le centre de l'image, en petit carré. */
export async function preparePhoto(file: File): Promise<string> {
  const unreadable = new Error("Cette image n'est pas lisible");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw unreadable;
  });
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = PHOTO_SIZE;
  const context = canvas.getContext("2d");
  if (!context) throw unreadable;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, PHOTO_SIZE, PHOTO_SIZE);
  context.imageSmoothingQuality = "high";
  context.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    PHOTO_SIZE,
    PHOTO_SIZE
  );
  return canvas.toDataURL("image/jpeg", 0.85);
}
