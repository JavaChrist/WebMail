"use client";

import { useState } from "react";
import Modal from "@/components/Modal";
import SelectMenu from "@/components/SelectMenu";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "@/components/settings/ui";
import { useUnsavedWork } from "@/hooks/useUnsavedWork";
import {
  DEFAULT_LIST,
  TASK_PRIORITIES,
  type TaskInput,
  type TaskList,
  type TaskPriority,
} from "@/lib/tasks";

const INPUT =
  "min-h-[44px] w-full rounded-[9px] border bg-surface px-3 text-base font-normal text-ink sm:text-sm";
const LABEL = "flex min-w-0 flex-col gap-1.5 text-[13px] font-semibold";

/** Création ou modification d'une tâche. Monté seulement quand il est ouvert. */
export default function TaskModal({
  task: initial,
  lists,
  onClose,
  onSave,
}: {
  task: TaskInput;
  lists: TaskList[];
  onClose: () => void;
  /** Rend `false` si l'enregistrement échoue : la saisie reste alors ouverte. */
  onSave: (task: TaskInput) => Promise<boolean>;
}) {
  const [task, setTask] = useState(initial);
  const [saving, setSaving] = useState(false);
  useUnsavedWork(true);

  return (
    <Modal
      title={initial.id ? "Modifier la tâche" : "Nouvelle tâche"}
      width="sm:max-w-xl"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={SECONDARY_BUTTON}>
            Annuler
          </button>
          <button type="submit" form="task-form" disabled={saving} className={PRIMARY_BUTTON}>
            {initial.id ? "Enregistrer" : "Créer la tâche"}
          </button>
        </>
      }
    >
      <form
        id="task-form"
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          if (!(await onSave(task))) setSaving(false);
        }}
        className="grid grid-cols-1 gap-4 sm:grid-cols-3"
      >
        <label className={`${LABEL} sm:col-span-3`}>
          Titre
          <input
            type="text"
            required
            pattern=".*\S.*"
            maxLength={300}
            autoComplete="off"
            autoFocus={!initial.id}
            value={task.title}
            onChange={(e) => setTask({ ...task, title: e.target.value })}
            className={INPUT}
          />
        </label>
        <label className={LABEL}>
          Échéance
          <input
            type="date"
            value={task.due}
            onChange={(e) => setTask({ ...task, due: e.target.value })}
            className={INPUT}
          />
        </label>
        <label className={LABEL}>
          Priorité
          <SelectMenu
            value={task.priority}
            onChange={(e) => setTask({ ...task, priority: e.target.value as TaskPriority })}
            className={INPUT}
            wrapClassName="w-full"
          >
            {Object.entries(TASK_PRIORITIES).map(([key, { label }]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </SelectMenu>
        </label>
        <label className={LABEL}>
          Liste
          <SelectMenu
            value={task.listId}
            onChange={(e) => setTask({ ...task, listId: e.target.value })}
            className={INPUT}
            wrapClassName="w-full"
          >
            {[DEFAULT_LIST, ...lists].map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </SelectMenu>
        </label>
        <label className={`${LABEL} sm:col-span-3`}>
          Notes
          <textarea
            value={task.notes}
            maxLength={10_000}
            onChange={(e) => setTask({ ...task, notes: e.target.value })}
            rows={5}
            className={`${INPUT} py-2.5`}
          />
        </label>
      </form>
    </Modal>
  );
}
