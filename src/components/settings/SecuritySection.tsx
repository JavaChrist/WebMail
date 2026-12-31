"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { sendPasswordResetEmail } from "firebase/auth";
import { KeyRound, LogOut, UserCheck } from "lucide-react";
import { auth } from "@/config/firebase";
import { signOutHere } from "@/lib/session";
import { useSettings } from "@/context/SettingsContext";
import type { SectionProps } from "./sections";
import {
  AccountDot,
  Card,
  LINK_BUTTON,
  Note,
  Radios,
  Row,
  Rows,
  SECONDARY_BUTTON,
} from "./ui";

interface Props extends SectionProps {
  /** Ouvre la fiche d'un compte pour y saisir son nouveau mot de passe. */
  onEditAccount: (accountId: string) => void;
}

export default function SecuritySection({ accounts, onEditAccount, showToast }: Props) {
  const router = useRouter();
  const { settings, update } = useSettings();
  const { remoteImages, imageSenders } = settings.mail;
  const [sending, setSending] = useState(false);
  const user = auth.currentUser;
  const hasPassword = user?.providerData.some((p) => p.providerId === "password");

  const sendReset = async () => {
    if (!user?.email) return;
    setSending(true);
    try {
      await sendPasswordResetEmail(auth, user.email);
      showToast(`Lien envoyé à ${user.email}`);
    } catch {
      showToast("Le lien n'a pas pu être envoyé", "error");
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <Card
        title="Images externes"
        description="Limiter le pistage par les images distantes"
        open
      >
        <Radios
          title="Afficher les images externes"
          value={remoteImages}
          choices={[
            { value: "ask", label: "Jamais sans mon accord" },
            { value: "allowed", label: "Seulement pour les expéditeurs autorisés" },
            { value: "always", label: "Toujours" },
          ]}
          onChange={(value) => update("mail", { remoteImages: value })}
        />
        {remoteImages === "allowed" &&
          (imageSenders.length ? (
            <Rows>
              {imageSenders.map((email) => (
                <Row key={email} icon={<UserCheck size={19} />} title={email}>
                  <button
                    type="button"
                    className={LINK_BUTTON}
                    onClick={() =>
                      update("mail", {
                        imageSenders: imageSenders.filter((e) => e !== email),
                      })
                    }
                  >
                    Retirer
                  </button>
                </Row>
              ))}
            </Rows>
          ) : (
            <p className="text-[13px] text-muted">
              Aucun expéditeur autorisé. Le bouton « Toujours pour cet expéditeur »
              d&apos;un message l&apos;ajoute ici.
            </p>
          ))}
      </Card>

      <Card
        title="Mot de passe de WebMail"
        description="Celui qui ouvre cette application"
      >
        {hasPassword ? (
          <>
            <p className="text-sm text-muted">
              Un lien de changement est envoyé à {user?.email}.
            </p>
            <button
              type="button"
              disabled={sending}
              onClick={sendReset}
              className={SECONDARY_BUTTON}
            >
              <KeyRound size={17} />
              {sending ? "Envoi…" : "Changer le mot de passe"}
            </button>
          </>
        ) : (
          <p className="text-sm text-muted">
            Vous vous connectez avec Google : le mot de passe se change dans votre
            compte Google.
          </p>
        )}
      </Card>

      <Card title="Mot de passe de vos boîtes" description="Celui de chaque adresse email">
        <Note>
          Ce mot de passe se change chez votre hébergeur. Indiquez ensuite le nouveau
          ici pour que WebMail continue de recevoir.
        </Note>
        {accounts.length > 0 && (
          <Rows>
            {accounts.map((a) => (
              <Row
                key={a.id}
                icon={<AccountDot color={a.color} />}
                title={a.displayName}
                detail={a.email}
              >
                <button
                  type="button"
                  className={LINK_BUTTON}
                  onClick={() => onEditAccount(a.id)}
                >
                  Mettre à jour
                </button>
              </Row>
            ))}
          </Rows>
        )}
      </Card>

      <Card title="Session" description="Fermer WebMail sur cet appareil">
        <button
          type="button"
          className={SECONDARY_BUTTON}
          onClick={() => signOutHere().then(() => router.push("/login"))}
        >
          <LogOut size={17} />
          Se déconnecter
        </button>
      </Card>
    </>
  );
}
