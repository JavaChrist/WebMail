import { Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import AppShell from "./AppShell";
import { THEME_SCRIPT } from "@/lib/theme";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const title = Space_Grotesk({ subsets: ["latin"], variable: "--font-title" });

export const metadata: Metadata = {
  title: "WebMail",
  description: "Messagerie moderne",
  applicationName: "WebMail",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "WebMail",
  },
  other: {
    // Balise standard (remplace l'avertissement de dépréciation apple-mobile-web-app-capable)
    "mobile-web-app-capable": "yes",
  },
  icons: {
    icon: [
      { url: "/icone/mail/icon-16.png", sizes: "16x16", type: "image/png" },
      { url: "/icone/mail/icon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icone/mail/icon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/icone/mail/icon-96.png", sizes: "96x96", type: "image/png" },
      { url: "/icone/mail/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    shortcut: "/icone/mail/icon-32.png",
    apple: "/icone/mail/apple-180.png",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#1D2024",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // Le script ci-dessous modifie <html> avant React.
    <html
      lang="fr"
      className={`${inter.variable} ${title.variable}`}
      suppressHydrationWarning
    >
      <body className="font-sans">
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
