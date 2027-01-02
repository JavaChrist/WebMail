import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "WebMail",
    short_name: "WebMail",
    description: "Messagerie moderne (IMAP/SMTP)",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#1D2024",
    theme_color: "#1D2024",
    // Changer une image demande une nouvelle adresse : sinon Chrome garde l'ancienne icône.
    icons: [
      { src: "/icone/mail/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icone/mail/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icone/mail/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
