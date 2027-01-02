import { NextResponse } from "next/server";
import type { DocumentReference } from "firebase-admin/firestore";
import { adminDb } from "@/config/firebase-admin";
import { ApiError, errorResponse, readJson, verifyRequest } from "@/lib/mail/apiAuth";
import {
  MAX_LISTS,
  MAX_TASKS,
  readListName,
  readTask,
  type Task,
  type TaskList,
} from "@/lib/tasks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Sous-collections fermées au navigateur par les règles Firestore.
const of = (uid: string, name: "tasks" | "taskLists") =>
  adminDb.collection("userSettings").doc(uid).collection(name);

export async function GET(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    const [tasks, lists] = await Promise.all([
      of(uid, "tasks").get(),
      of(uid, "taskLists").get(),
    ]);
    return NextResponse.json({
      tasks: tasks.docs.map((d) => ({ ...d.data(), id: d.id }) as Task),
      lists: lists.docs
        .map((d): TaskList => ({ id: d.id, name: String(d.data().name) }))
        .sort((a, b) => a.name.localeCompare(b.name, "fr")),
    });
  } catch (error) {
    return errorResponse(error, "Erreur de lecture des tâches");
  }
}

function docId(value: unknown): string {
  if (typeof value !== "string" || !/^[\w-]{1,200}$/.test(value)) {
    throw new ApiError("Élément introuvable", 404);
  }
  return value;
}

async function removeAll(refs: DocumentReference[]) {
  // Firestore limite un lot à 500 écritures.
  for (let i = 0; i < refs.length; i += 500) {
    const batch = adminDb.batch();
    refs.slice(i, i + 500).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
}

async function saveTask(uid: string, value: unknown): Promise<Task> {
  const fields = readTask(value);
  if (typeof fields === "string") throw new ApiError(fields);
  if (
    fields.listId &&
    !(await of(uid, "taskLists").doc(docId(fields.listId)).get()).exists
  ) {
    throw new ApiError("Cette liste n'existe plus", 404);
  }
  const tasks = of(uid, "tasks");
  const { id } = value as { id?: unknown };
  const now = Date.now();
  if (id) {
    const ref = tasks.doc(docId(id));
    const before = (await ref.get()).data() as Task | undefined;
    if (!before) throw new ApiError("Cette tâche n'existe plus", 404);
    const task = {
      ...fields,
      createdAt: before.createdAt,
      doneAt: !fields.done ? 0 : before.done ? before.doneAt : now,
    };
    await ref.set(task);
    return { ...task, id: ref.id };
  }
  if ((await tasks.count().get()).data().count >= MAX_TASKS) {
    throw new ApiError(`${MAX_TASKS} tâches au maximum`);
  }
  const task = { ...fields, createdAt: now, doneAt: fields.done ? now : 0 };
  return { ...task, id: (await tasks.add(task)).id };
}

async function saveList(uid: string, value: unknown): Promise<TaskList> {
  const { id, name: rawName } = (value ?? {}) as { id?: unknown; name?: unknown };
  const name = readListName(rawName);
  if (!name) throw new ApiError("Un nom est requis");
  const lists = of(uid, "taskLists");
  if (id) {
    const ref = lists.doc(docId(id));
    if (!(await ref.get()).exists) throw new ApiError("Cette liste n'existe plus", 404);
    await ref.set({ name });
    return { id: ref.id, name };
  }
  if ((await lists.count().get()).data().count >= MAX_LISTS) {
    throw new ApiError(`${MAX_LISTS} listes au maximum`);
  }
  return { id: (await lists.add({ name })).id, name };
}

/** Une opération par requête : `saveTask`, `removeTasks`, `saveList` ou `removeList`. */
export async function POST(request: Request) {
  try {
    const { uid } = await verifyRequest(request);
    const body = await readJson(request);

    if (body.saveTask !== undefined) {
      return NextResponse.json({ task: await saveTask(uid, body.saveTask) });
    }
    if (body.saveList !== undefined) {
      return NextResponse.json({ list: await saveList(uid, body.saveList) });
    }
    if (Array.isArray(body.removeTasks)) {
      const ids = body.removeTasks.slice(0, MAX_TASKS).map(docId);
      await removeAll(ids.map((id) => of(uid, "tasks").doc(id)));
    } else if (body.removeList !== undefined) {
      const id = docId(body.removeList);
      const tasks = await of(uid, "tasks").where("listId", "==", id).get();
      // La liste en dernier : un échec en route laisse de quoi recommencer.
      await removeAll([...tasks.docs.map((d) => d.ref), of(uid, "taskLists").doc(id)]);
    } else {
      throw new ApiError("Requête invalide");
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    return errorResponse(error, "Erreur d'enregistrement des tâches");
  }
}
