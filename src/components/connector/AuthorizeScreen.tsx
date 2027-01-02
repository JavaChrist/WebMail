"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { onAuthStateChanged, type User } from "firebase/auth";
import { ShieldAlert } from "lucide-react";
import { auth } from "@/config/firebase";
import Login from "@/components/Login";
import { PRIMARY_BUTTON, SECONDARY_BUTTON, Toggle } from "@/components/settings/ui";
import {
  answerUrl,
  checkAuthorize,
  type AuthorizeCheck,
} from "@/lib/connector/authorizeRequest";
import { RIGHT_IDS, RIGHTS, type Right } from "@/lib/connector/rights";
import { apiJson } from "@/lib/mail/apiClient";
import { signOutHere } from "@/lib/session";

/** Demande l'accord de la personne avant d'ouvrir WebMail à un assistant. */
export default function AuthorizeScreen() {
  const [check, setCheck] = useState<AuthorizeCheck | null>(null);
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [rights, setRights] = useState<Right[]>(RIGHT_IDS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const { search, origin } = window.location;
    const result = checkAuthorize(new URLSearchParams(search), origin);
    setCheck(result);
    if ("back" in result) window.location.replace(result.back);
    return onAuthStateChanged(auth, setUser);
  }, []);

  if (!check || "back" in check || user === undefined) return null;

  if ("refused" in check) {
    return (
      <Panel>
        <h1 className="flex items-center gap-2 font-title text-xl font-semibold">
          <ShieldAlert size={22} className="flex-none text-red-500" />
          Demande refusée
        </h1>
        <p className="text-sm">
          {check.refused} Si vous n&apos;êtes pas à l&apos;origine de cette page, fermez-la.
        </p>
      </Panel>
    );
  }

  if (!user) return <Login onDone={() => undefined} />;

  const { request } = check;
  const approve = async () => {
    setBusy(true);
    setError("");
    try {
      const { url } = await apiJson<{ url: string }>("/api/connector/authorize", {
        query: window.location.search,
        rights,
      });
      window.location.assign(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "La connexion a échoué");
      setBusy(false);
    }
  };
  const refuse = () =>
    window.location.assign(
      answerUrl(request, window.location.origin, { error: "access_denied" })
    );

  return (
    <Panel>
      <Image src="/icone/mail/icon-192.png" alt="" width={64} height={64} priority />
      <div>
        <h1 className="font-title text-xl font-semibold">
          Connecter {request.clientName} à WebMail ?
        </h1>
        <p className="mt-1 break-words text-sm text-muted">
          Compte {user.email}.{" "}
          <button
            type="button"
            onClick={() => signOutHere()}
            className="font-medium text-accent-text underline"
          >
            Changer de compte
          </button>
        </p>
      </div>
      <fieldset className="flex flex-col gap-2" disabled={busy}>
        <legend className="mb-2 text-sm font-semibold">
          {request.clientName} pourra utiliser :
        </legend>
        {RIGHTS.map(({ id, label, detail }) => (
          <div key={id}>
            <Toggle
              label={label}
              checked={rights.includes(id)}
              onChange={(on) =>
                setRights((list) => (on ? [...list, id] : list.filter((r) => r !== id)))
              }
            />
            <p className="-mt-1 pl-7 text-[13px] text-muted">{detail}</p>
          </div>
        ))}
      </fieldset>
      <p className="text-[13px] text-muted">
        {request.clientName} ne peut pas envoyer d&apos;email. Ce qu&apos;il lit est transmis
        à son éditeur. Vous pouvez couper l&apos;accès à tout moment dans Réglages, Assistant
        IA. Après votre accord, vous revenez sur {new URL(request.redirectUri).hostname}.
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" disabled={busy} onClick={refuse} className={SECONDARY_BUTTON}>
          Refuser
        </button>
        <button
          type="button"
          disabled={busy || !rights.length}
          onClick={approve}
          className={PRIMARY_BUTTON}
        >
          {busy ? "Connexion…" : "Autoriser"}
        </button>
      </div>
    </Panel>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex w-full max-w-md flex-col gap-5 rounded-2xl bg-surface p-6 text-ink shadow-lg sm:p-8">
      {children}
    </div>
  );
}
