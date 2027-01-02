"use client";

import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { auth } from "@/config/firebase";
import {
  disablePush,
  enablePush,
  pushStatus,
  pushSupport,
  testPush,
  type PushSupport,
} from "@/lib/pushClient";
import { Card, Note, Radios, SECONDARY_BUTTON, Toggle } from "./ui";
import type { SectionProps } from "./sections";

export default function NotificationsSection({ showToast }: SectionProps) {
  const [support, setSupport] = useState<PushSupport | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [on, setOn] = useState(false);
  const [detail, setDetail] = useState(true);
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const found = pushSupport();
    setSupport(found);
    if (found !== "ready") return setBusy(false);
    setBlocked(Notification.permission === "denied");
    pushStatus()
      .then((status) => {
        if (cancelled) return;
        setOn(status.subscribed);
        setDetail(status.detail);
      })
      .catch(() => {
        if (!cancelled) showToast("L'état des notifications n'a pas pu être lu", "error");
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showToast]);

  const run = async (action: () => Promise<void>, done: string) => {
    setBusy(true);
    try {
      await action();
      showToast(done);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Une erreur est survenue", "error");
    } finally {
      setBlocked(Notification.permission === "denied");
      setBusy(false);
    }
  };

  const save = (nextDetail: boolean, done: string) =>
    run(async () => {
      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error("Vous devez être connecté");
      await enablePush(uid, nextDetail);
      setOn(true);
      setDetail(nextDetail);
    }, done);

  const toggle = (next: boolean) =>
    next
      ? save(detail, "Notifications activées sur cet appareil")
      : run(async () => {
          await disablePush();
          setOn(false);
        }, "Notifications arrêtées sur cet appareil");

  return (
    <>
      <Card
        title="Nouveaux emails"
        description="Être prévenu sur cet appareil, même quand WebMail est fermé"
        open
      >
        {support === "install" && (
          <Note>
            Dans Safari, touchez Partager, puis « Sur l&apos;écran d&apos;accueil », et
            ouvrez WebMail depuis cette icône.
          </Note>
        )}
        {support === "none" && (
          <Note>Ce navigateur ne sait pas recevoir de notifications.</Note>
        )}
        {blocked && (
          <Note>
            Notifications bloquées : autorisez-les avec l&apos;icône à gauche de l&apos;adresse, puis
            rechargez la page.
          </Note>
        )}
        {support === "ready" && (
          <fieldset disabled={busy || blocked} className="contents">
            <Toggle
              label="Afficher les notifications sur cet appareil"
              checked={on}
              onChange={toggle}
            />
            {on && (
              <>
                <Radios
                  title="Contenu"
                  value={detail ? "full" : "discreet"}
                  choices={[
                    { value: "full", label: "Expéditeur et objet" },
                    { value: "discreet", label: "Discret : seulement « Nouvel email » et la boîte" },
                  ]}
                  onChange={(value) => save(value === "full", "Choix enregistré")}
                />
                <button
                  type="button"
                  className={SECONDARY_BUTTON}
                  onClick={() => run(testPush, "Essai envoyé")}
                >
                  <BellRing size={17} />
                  Envoyer un essai
                </button>
              </>
            )}
          </fieldset>
        )}
        <p className="text-[13px] text-muted">Relève automatique toutes les 5 minutes.</p>
      </Card>
    </>
  );
}
