import type { Metadata } from "next";
import AuthorizeScreen from "@/components/connector/AuthorizeScreen";

export const metadata: Metadata = { title: "Connecter un assistant - WebMail" };

/** Ouverte par Claude ou ChatGPT quand on y ajoute WebMail. */
export default function AuthorizePage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas p-4">
      <AuthorizeScreen />
    </div>
  );
}
