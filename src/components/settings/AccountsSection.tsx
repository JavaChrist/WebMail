"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { fr } from "date-fns/locale";
import { auth } from "@/config/firebase";
import MailAccountModal from "@/components/mail/MailAccountModal";
import MailConfirmModal from "@/components/mail/MailConfirmModal";
import {
  deleteAccount,
  removeBlockedSender,
  saveAccount,
  setActiveAccount,
  type MailAccountFormValues,
} from "@/lib/mail/accountService";
import type { MailAccount } from "@/types/mail";
import type { SectionProps } from "./sections";
import { AccountDot, Card, LINK_BUTTON, PRIMARY_BUTTON, Row, Rows } from "./ui";

interface Props extends SectionProps {
  /** Compte à ouvrir tout de suite (depuis Sécurité). */
  editAccountId: string | null;
  onEditHandled: () => void;
}

export default function AccountsSection({
  accounts,
  reloadAccounts,
  showToast,
  editAccountId,
  onEditHandled,
}: Props) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MailAccount | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MailAccount | null>(null);
  const [deleting, setDeleting] = useState(false);

  const openModal = (account: MailAccount | null) => {
    setEditing(account);
    setModalOpen(true);
  };
  const closeModal = () => {
    setModalOpen(false);
    setEditing(null);
  };

  useEffect(() => {
    const account = accounts.find((a) => a.id === editAccountId);
    if (!account) return;
    openModal(account);
    onEditHandled();
  }, [accounts, editAccountId, onEditHandled]);

  const handleSave = async (values: MailAccountFormValues) => {
    const user = auth.currentUser;
    if (!user) {
      showToast("Vous devez être connecté", "error");
      return;
    }
    try {
      await saveAccount(user.uid, values, editing?.id);
      showToast(editing ? "Compte mis à jour" : "Compte créé");
      closeModal();
      await reloadAccounts();
    } catch (error) {
      console.error(error);
      showToast(
        error instanceof Error ? error.message : "Erreur lors de la sauvegarde",
        "error"
      );
    }
  };

  const handleUnblock = async (account: MailAccount, email: string) => {
    try {
      await removeBlockedSender(account.id, email);
      setEditing({
        ...account,
        blockedSenders: (account.blockedSenders ?? []).filter((e) => e !== email),
      });
      await reloadAccounts();
    } catch {
      showToast("L'expéditeur n'a pas pu être débloqué", "error");
    }
  };

  // Ouvre la confirmation forte : « Supprimer le compte » ne supprime jamais directement.
  const requestDelete = async (account: MailAccount) => {
    setModalOpen(false);
    setDeleteTarget(account);
  };

  const confirmDelete = async () => {
    const account = deleteTarget;
    if (!account || !auth.currentUser) return;
    setDeleting(true);
    try {
      const res = await deleteAccount(account.id);
      // Si le compte supprimé était celui ouvert par défaut, en choisir un autre.
      const next = accounts.find((a) => a.id !== account.id);
      if (account.isActive && next) {
        await setActiveAccount(auth.currentUser.uid, next.id);
      }
      showToast(
        `Compte supprimé (${res.folders} dossier(s), ${res.messages} message(s))`
      );
      setDeleteTarget(null);
      setEditing(null);
      await reloadAccounts();
    } catch (error) {
      console.error(error);
      showToast("Erreur lors de la suppression", "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Card
        title="Vos comptes"
        description="Adresses, serveurs et signatures. Tous sont relevés en même temps."
        open
      >
        <button type="button" onClick={() => openModal(null)} className={PRIMARY_BUTTON}>
          <Plus size={17} />
          Ajouter un compte
        </button>
        {accounts.length > 0 ? (
          <Rows>
            {accounts.map((a) => (
              <Row
                key={a.id}
                icon={<AccountDot color={a.color} />}
                title={a.displayName}
                detail={`${a.email}, ${
                  a.lastSyncAt
                    ? `relevé ${formatDistanceToNow(a.lastSyncAt, { locale: fr, addSuffix: true })}`
                    : "pas encore relevé"
                }`}
              >
                <button type="button" className={LINK_BUTTON} onClick={() => openModal(a)}>
                  Modifier
                </button>
              </Row>
            ))}
          </Rows>
        ) : (
          <p className="text-sm text-muted">Aucun compte. Ajoutez-en un pour commencer.</p>
        )}
      </Card>

      <MailAccountModal
        isOpen={modalOpen}
        account={editing}
        onClose={closeModal}
        onSave={handleSave}
        onDelete={requestDelete}
        onUnblock={handleUnblock}
      />

      <MailConfirmModal
        isOpen={!!deleteTarget}
        title="Supprimer le compte"
        destructive
        confirmLabel="Supprimer définitivement"
        loading={deleting}
        requireText={deleteTarget?.email}
        requireTextLabel={
          deleteTarget
            ? `Pour confirmer, retapez l'adresse : ${deleteTarget.email}`
            : undefined
        }
        message={
          deleteTarget
            ? `Supprimer le compte ${deleteTarget.email} ? Cette action supprimera définitivement le compte ET tous ses dossiers et messages dans WebMail (votre boîte chez l'hébergeur n'est pas touchée). Action irréversible.`
            : ""
        }
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </>
  );
}
