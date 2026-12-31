"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  ListFilter,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import Modal from "@/components/Modal";
import MailConfirmModal from "@/components/mail/MailConfirmModal";
import { useSettings } from "@/context/SettingsContext";
import { useUnsavedWork } from "@/hooks/useUnsavedWork";
import type { MessageAction } from "@/lib/mail/messageActions";
import { listMessagesByFolder, runMessageAction } from "@/lib/mail/messageService";
import {
  RULE_ACTIONS,
  RULE_FIELDS,
  RULE_OPERATORS,
  runRules,
  type MailRule,
  type RuleAction,
  type RuleCondition,
} from "@/lib/mail/rules";
import { htmlToPlainText } from "@/lib/mail/text";
import { MESSAGES_EVENT } from "@/lib/settingsLink";
import type { MailFolder } from "@/types/mail";
import type { SectionProps } from "./sections";
import {
  Card,
  FIELD,
  Group,
  LINK_BUTTON,
  Note,
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
  Toggle,
} from "./ui";
import SelectMenu from "@/components/SelectMenu";

/** Messages de la réception examinés par « Appliquer maintenant ». */
const APPLY_LIMIT = 300;

const ICON =
  "flex h-10 w-10 flex-none items-center justify-center rounded-lg text-muted hover:bg-subtle disabled:opacity-30";
const entries = <T extends string>(labels: Record<T, string>) =>
  Object.entries(labels) as [T, string][];

type FoldersByAccount = Record<string, MailFolder[]>;

/** Une règle ne range ni dans la réception (point de départ) ni dans les envois. */
const targetsOf = (folders: MailFolder[] = []) =>
  folders.filter((f) => !["inbox", "sent", "drafts", "trash"].includes(f.folderType));

function describe(rule: MailRule, folders: MailFolder[] = []): string {
  const conditions = rule.conditions.map((c) =>
    c.field === "attachment"
      ? c.value === "non"
        ? "sans pièce jointe"
        : "avec pièce jointe"
      : `${RULE_FIELDS[c.field].toLowerCase()} ${RULE_OPERATORS[c.op]} « ${c.value} »`
  );
  const actions = rule.actions.map((a) =>
    a.type === "move"
      ? `classer dans ${folders.find((f) => f.id === a.folderId)?.name ?? "un dossier supprimé"}`
      : RULE_ACTIONS[a.type].toLowerCase()
  );
  return `Si ${conditions.join(rule.match === "all" ? " et " : " ou ")} : ${actions.join(", ")}.`;
}

function RuleModal({
  rule,
  accounts,
  folders,
  onClose,
  onSave,
  showToast,
}: {
  rule: MailRule;
  accounts: SectionProps["accounts"];
  folders: FoldersByAccount;
  onClose: () => void;
  onSave: (rule: MailRule) => void;
  showToast: SectionProps["showToast"];
}) {
  useUnsavedWork(true);
  const [values, setValues] = useState(rule);
  const patch = (next: Partial<MailRule>) => setValues((v) => ({ ...v, ...next }));
  const targets = targetsOf(folders[values.accountId]);

  const setCondition = (index: number, next: Partial<RuleCondition>) =>
    patch({
      conditions: values.conditions.map((c, i) => (i === index ? { ...c, ...next } : c)),
    });
  const setAction = (index: number, next: Partial<RuleAction>) =>
    patch({ actions: values.actions.map((a, i) => (i === index ? { ...a, ...next } : a)) });

  const save = () => {
    const incomplete =
      !values.conditions.length ||
      values.conditions.some((c) => c.field !== "attachment" && !c.value.trim());
    if (!values.name.trim()) return showToast("Donnez un nom à la règle", "error");
    if (incomplete) return showToast("Complétez chaque condition", "error");
    if (!values.actions.length) return showToast("Ajoutez une action", "error");
    if (values.actions.some((a) => a.type === "move" && !targets.some((t) => t.id === a.folderId))) {
      return showToast("Choisissez le dossier de classement", "error");
    }
    onSave({ ...values, name: values.name.trim() });
  };

  const remove = (label: string, onClick: () => void) => (
    <button type="button" aria-label={label} title={label} onClick={onClick} className={ICON}>
      <Trash2 size={17} />
    </button>
  );

  return (
    <Modal
      title={rule.name ? "Modifier la règle" : "Nouvelle règle"}
      width="sm:max-w-3xl"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={SECONDARY_BUTTON}>
            Annuler
          </button>
          <button type="button" onClick={save} className={PRIMARY_BUTTON}>
            Enregistrer
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap gap-4">
          <label className="flex flex-[2_1_240px] flex-col gap-1.5 text-sm font-semibold">
            Nom
            <input
              type="text"
              value={values.name}
              onChange={(e) => patch({ name: e.target.value })}
              placeholder="Factures"
              maxLength={120}
              className={FIELD}
            />
          </label>
          <label className="flex flex-[1_1_200px] flex-col gap-1.5 text-sm font-semibold">
            Boîte
            <SelectMenu
              value={values.accountId}
              // Les dossiers dépendent de la boîte : ils sont à choisir de nouveau.
              onChange={(e) =>
                patch({
                  accountId: e.target.value,
                  actions: values.actions.map((a) => ({ ...a, folderId: "" })),
                })
              }
              className={FIELD}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.email}
                </option>
              ))}
            </SelectMenu>
          </label>
        </div>

        <Group title="Conditions">
          <SelectMenu
            aria-label="Conditions à remplir"
            value={values.match}
            onChange={(e) => patch({ match: e.target.value as MailRule["match"] })}
            className={FIELD}
            wrapClassName="self-start"
          >
            <option value="all">Toutes les conditions sont remplies</option>
            <option value="any">Au moins une condition est remplie</option>
          </SelectMenu>
          {values.conditions.map((c, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl bg-subtle p-2.5">
              <SelectMenu
                aria-label="Élément du message"
                value={c.field}
                onChange={(e) =>
                  setCondition(i, {
                    field: e.target.value as RuleCondition["field"],
                    value: e.target.value === "attachment" ? "oui" : c.field === "attachment" ? "" : c.value,
                  })
                }
                className={FIELD}
                wrapClassName="flex-[1_1_150px]"
              >
                {entries(RULE_FIELDS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </SelectMenu>
              {c.field === "attachment" ? (
                <SelectMenu
                  aria-label="Présence d'une pièce jointe"
                  value={c.value}
                  onChange={(e) => setCondition(i, { value: e.target.value })}
                  className={FIELD}
                  wrapClassName="flex-[2_1_200px]"
                >
                  <option value="oui">présente</option>
                  <option value="non">absente</option>
                </SelectMenu>
              ) : (
                <>
                  <SelectMenu
                    aria-label="Comparaison"
                    value={c.op}
                    onChange={(e) =>
                      setCondition(i, { op: e.target.value as RuleCondition["op"] })
                    }
                    className={FIELD}
                    wrapClassName="flex-[1_1_140px]"
                  >
                    {entries(RULE_OPERATORS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </SelectMenu>
                  <input
                    type="text"
                    aria-label="Texte recherché"
                    value={c.value}
                    onChange={(e) => setCondition(i, { value: e.target.value })}
                    maxLength={500}
                    className={`${FIELD} min-w-0 flex-[2_1_170px]`}
                  />
                </>
              )}
              {remove("Retirer la condition", () =>
                patch({ conditions: values.conditions.filter((_, x) => x !== i) })
              )}
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              patch({
                conditions: [...values.conditions, { field: "subject", op: "contains", value: "" }],
              })
            }
            className={`${LINK_BUTTON} flex items-center gap-1.5 self-start`}
          >
            <Plus size={16} />
            Ajouter une condition
          </button>
        </Group>

        <Group title="Actions">
          {values.actions.map((a, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl bg-subtle p-2.5">
              <SelectMenu
                aria-label="Action"
                value={a.type}
                onChange={(e) => setAction(i, { type: e.target.value as RuleAction["type"] })}
                className={FIELD}
                wrapClassName="flex-[1_1_180px]"
              >
                {entries(RULE_ACTIONS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </SelectMenu>
              {a.type === "move" && (
                <SelectMenu
                  aria-label="Dossier"
                  value={targets.some((t) => t.id === a.folderId) ? a.folderId : ""}
                  onChange={(e) => setAction(i, { folderId: e.target.value })}
                  className={FIELD}
                  wrapClassName="min-w-0 flex-[2_1_200px]"
                >
                  <option value="" disabled>
                    Choisir un dossier
                  </option>
                  {targets.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </SelectMenu>
              )}
              {remove("Retirer l'action", () =>
                patch({ actions: values.actions.filter((_, x) => x !== i) })
              )}
            </div>
          ))}
          <button
            type="button"
            onClick={() => patch({ actions: [...values.actions, { type: "read", folderId: "" }] })}
            className={`${LINK_BUTTON} flex items-center gap-1.5 self-start`}
          >
            <Plus size={16} />
            Ajouter une action
          </button>
        </Group>

        <Toggle
          label="Traiter aussi les règles suivantes"
          checked={values.next}
          onChange={(next) => patch({ next })}
        />
      </div>
    </Modal>
  );
}

/** Applique les règles actives d'une boîte à ce qui est déjà en réception. */
async function applyNow(rules: MailRule[], accountId: string, folders: MailFolder[]) {
  const idOf = (type: string) => folders.find((f) => f.folderType === type)?.id;
  const inbox = idOf("inbox");
  if (!inbox) throw new Error("Boîte de réception introuvable");
  const groups = new Map<string, { ids: string[]; action: MessageAction; target?: string }>();
  const touched = new Set<string>();
  const add = (id: string, action: MessageAction, target?: string) => {
    const key = `${action}:${target ?? ""}`;
    const group = groups.get(key) ?? { ids: [], action, target };
    group.ids.push(id);
    groups.set(key, group);
    touched.add(id);
  };
  for (const m of await listMessagesByFolder(accountId, inbox, APPLY_LIMIT)) {
    const { read, star, target } = runRules(rules, accountId, {
      ...m,
      text: m.contentText || htmlToPlainText(m.contentHtml ?? ""),
    });
    if (read && !m.read) add(m.id, "read");
    if (star && !m.starred) add(m.id, "star");
    const folder = target === "trash" ? idOf("trash") : target?.folderId;
    if (folder && folders.some((f) => f.id === folder)) add(m.id, "move", folder);
  }
  // Lu et favori d'abord, tant que le message est à sa place.
  const ordered = Array.from(groups.values()).sort(
    (a, b) => Number(a.action === "move") - Number(b.action === "move")
  );
  for (const { ids, action, target } of ordered) await runMessageAction(ids, action, target);
  return touched.size;
}

export default function RulesCard({
  accounts,
  folders,
  showToast,
}: Pick<SectionProps, "accounts" | "showToast"> & { folders: FoldersByAccount }) {
  const { settings, update } = useSettings();
  const { rules } = settings.mail;
  const [editing, setEditing] = useState<MailRule | null>(null);
  const [removing, setRemoving] = useState<MailRule | null>(null);
  const [applying, setApplying] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragged, setDragged] = useState<string | null>(null);

  const save = (next: MailRule[]) => update("mail", { rules: next });

  /** Met la règle `id` à la place de `target`, dans la même boîte. */
  const place = (id: string, target: string) => {
    const from = rules.findIndex((r) => r.id === id);
    const to = rules.findIndex((r) => r.id === target);
    if (from < 0 || to < 0 || from === to || rules[from].accountId !== rules[to].accountId) {
      return;
    }
    const next = [...rules];
    const [rule] = next.splice(from, 1);
    next.splice(to, 0, rule);
    save(next);
  };

  const add = () =>
    setEditing({
      id: crypto.randomUUID(),
      accountId: accounts[0].id,
      name: "",
      enabled: true,
      match: "all",
      conditions: [{ field: "from", op: "contains", value: "" }],
      actions: [{ type: "move", folderId: "" }],
      next: false,
    });

  const apply = async () => {
    const list = applying ? folders[applying] : undefined;
    if (!applying || !list) return;
    setBusy(true);
    try {
      const count = await applyNow(rules, applying, list);
      showToast(count ? `${count} message(s) trié(s)` : "Aucun message concerné");
      setApplying(null);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Les règles ont échoué", "error");
    } finally {
      setBusy(false);
      window.dispatchEvent(new Event(MESSAGES_EVENT));
    }
  };

  return (
    <Card title="Règles" description="Trier automatiquement les messages qui arrivent">
      <Note>
        Ces règles s&apos;ajoutent à celles de votre hébergeur, qui trie avant l&apos;arrivée
        dans WebMail. Elles agissent quand WebMail relève la boîte, sur les nouveaux
        messages de la réception.
      </Note>
      <button
        type="button"
        disabled={!accounts.length}
        onClick={add}
        className={PRIMARY_BUTTON}
      >
        <Plus size={17} />
        Ajouter une règle
      </button>

      {accounts.map((account) => {
        const list = rules.filter((r) => r.accountId === account.id);
        if (!list.length) return null;
        return (
          <Group key={account.id} title={account.displayName} hint={account.email}>
            <ul className="divide-y divide-line rounded-xl border">
              {list.map((rule, i) => (
                <li
                  key={rule.id}
                  draggable
                  onDragStart={() => setDragged(rule.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragged) place(dragged, rule.id);
                  }}
                  onDragEnd={() => setDragged(null)}
                  className={`flex flex-wrap items-center gap-x-1 gap-y-1 py-2 pl-2 pr-1.5 ${
                    dragged === rule.id ? "opacity-40" : ""
                  }`}
                >
                  <GripVertical
                    size={17}
                    className="hidden flex-none cursor-grab text-muted md:block"
                  />
                  <div className="min-w-0 flex-[1_1_220px] px-1.5 text-sm">
                    <div className={`font-medium ${rule.enabled ? "" : "text-muted"}`}>
                      {rule.name}
                      {!rule.enabled && " (désactivée)"}
                    </div>
                    <div className="break-words text-[13px] text-muted">
                      {describe(rule, folders[account.id])}
                    </div>
                  </div>
                  <button type="button" className={LINK_BUTTON} onClick={() => setEditing(rule)}>
                    Modifier
                  </button>
                  <button
                    type="button"
                    className={LINK_BUTTON}
                    onClick={() =>
                      save(
                        rules.map((r) => (r.id === rule.id ? { ...r, enabled: !r.enabled } : r))
                      )
                    }
                  >
                    {rule.enabled ? "Désactiver" : "Activer"}
                  </button>
                  <button
                    type="button"
                    disabled={i === 0}
                    aria-label={`Monter ${rule.name}`}
                    onClick={() => place(rule.id, list[i - 1].id)}
                    className={ICON}
                  >
                    <ArrowUp size={17} />
                  </button>
                  <button
                    type="button"
                    disabled={i === list.length - 1}
                    aria-label={`Descendre ${rule.name}`}
                    onClick={() => place(rule.id, list[i + 1].id)}
                    className={ICON}
                  >
                    <ArrowDown size={17} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Supprimer ${rule.name}`}
                    onClick={() => setRemoving(rule)}
                    className={`${ICON} hover:text-red-500`}
                  >
                    <Trash2 size={17} />
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              disabled={busy || !list.some((r) => r.enabled) || !folders[account.id]}
              onClick={() => setApplying(account.id)}
              className={SECONDARY_BUTTON}
            >
              {busy ? <Loader2 size={17} className="animate-spin" /> : <ListFilter size={17} />}
              Appliquer à la réception actuelle
            </button>
          </Group>
        );
      })}

      {editing && (
        <RuleModal
          rule={editing}
          accounts={accounts}
          folders={folders}
          showToast={showToast}
          onClose={() => setEditing(null)}
          onSave={(rule) => {
            save(
              rules.some((r) => r.id === rule.id)
                ? rules.map((r) => (r.id === rule.id ? rule : r))
                : [...rules, rule]
            );
            setEditing(null);
            showToast("Règle enregistrée");
          }}
        />
      )}
      <MailConfirmModal
        isOpen={!!removing}
        title="Supprimer la règle"
        message={`« ${removing?.name ?? ""} » ne triera plus vos messages. Ceux déjà classés restent où ils sont.`}
        confirmLabel="Supprimer"
        destructive
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          save(rules.filter((r) => r.id !== removing?.id));
          setRemoving(null);
        }}
      />
      <MailConfirmModal
        isOpen={!!applying}
        title="Appliquer les règles"
        message={`Les règles actives vont trier les ${APPLY_LIMIT} derniers messages de la réception de cette boîte, sur votre messagerie aussi.`}
        confirmLabel="Appliquer"
        loading={busy}
        onCancel={() => setApplying(null)}
        onConfirm={apply}
      />
    </Card>
  );
}
