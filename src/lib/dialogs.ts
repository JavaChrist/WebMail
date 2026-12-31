/** Questions posées à l'utilisateur, affichées par `DialogHost`. Remplace les
    fenêtres natives `alert`, `confirm` et `prompt`. */
export interface DialogRequest {
  title: string;
  message?: string;
  confirmLabel?: string;
  destructive?: boolean;
  /** Information seule : un unique bouton. */
  notice?: boolean;
  field?: { label: string; value: string };
}

export interface PendingDialog extends DialogRequest {
  id: number;
  /** Texte saisi (vide sans champ), ou `null` si l'utilisateur renonce. */
  answer: (value: string | null) => void;
}

let queue: PendingDialog[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function setQueue(next: PendingDialog[]) {
  queue = next;
  listeners.forEach((notify) => notify());
}

export function subscribeDialogs(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const currentDialog = (): PendingDialog | null => queue[0] ?? null;

function open(request: DialogRequest): Promise<string | null> {
  return new Promise((resolve) => {
    const id = nextId++;
    const answer = (value: string | null) => {
      setQueue(queue.filter((d) => d.id !== id));
      resolve(value);
    };
    setQueue([...queue, { ...request, id, answer }]);
  });
}

export const askConfirm = async (request: Omit<DialogRequest, "notice" | "field">) =>
  (await open(request)) !== null;

/** Texte saisi, sans espaces autour, ou `null` (renoncement ou champ vide). */
export const askText = async (request: DialogRequest & Required<Pick<DialogRequest, "field">>) =>
  (await open(request))?.trim() || null;

export const showNotice = async (title: string, message?: string) => {
  await open({ title, message, notice: true });
};
