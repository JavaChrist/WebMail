import { apiFetch, apiJson } from "./mail/apiClient";
import type { Task, TaskInput, TaskList } from "./tasks";

export async function loadTasks(): Promise<{ tasks: Task[]; lists: TaskList[] }> {
  return (await apiFetch("/api/tasks")).json();
}

export const saveTask = async (task: TaskInput) =>
  (await apiJson<{ task: Task }>("/api/tasks", { saveTask: task })).task;

export const removeTasks = (ids: string[]) =>
  apiJson("/api/tasks", { removeTasks: ids });

export const saveList = async (list: { id?: string; name: string }) =>
  (await apiJson<{ list: TaskList }>("/api/tasks", { saveList: list })).list;

/** Supprime aussi les tâches de la liste. */
export const removeList = (id: string) => apiJson("/api/tasks", { removeList: id });
