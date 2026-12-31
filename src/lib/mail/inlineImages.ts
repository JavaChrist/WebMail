/** Image du corps envoyée avec le message, à la place d'un lien. */
export interface InlineImage {
  cid: string;
  filename: string;
  content: Buffer;
  contentType: string;
  contentDisposition: "inline";
}

/**
 * Sort les images `data:` du HTML : beaucoup de messageries (dont Gmail) les
 * effacent, alors qu'elles affichent les images jointes au message.
 */
export function extractInlineImages(
  html: string,
  newCid: () => string
): { html: string; images: InlineImage[] } {
  const known = new Map<string, InlineImage>();
  const out = html.replace(
    /(<img\b[^>]*?\ssrc\s*=\s*)(["'])data:(image\/(?:png|jpeg|gif|webp));base64,([A-Za-z0-9+/=\s]+)\2/gi,
    (_match, start: string, quote: string, type: string, data: string) => {
      let image = known.get(data);
      if (!image) {
        const contentType = type.toLowerCase();
        image = {
          cid: newCid(),
          filename: `image-${known.size + 1}.${contentType.slice(6).replace("jpeg", "jpg")}`,
          content: Buffer.from(data, "base64"),
          contentType,
          contentDisposition: "inline",
        };
        known.set(data, image);
      }
      return `${start}${quote}cid:${image.cid}${quote}`;
    }
  );
  return { html: out, images: Array.from(known.values()) };
}
