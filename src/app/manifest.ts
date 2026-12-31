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
    icons: [
      { src: "/icone/app-icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icone/app-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icone/app-icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
