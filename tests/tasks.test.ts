import { describe, expect, it } from "vitest";
import { groupTasks, inTaskView, matchesTask, readTask, type Task } from "@/lib/tasks";

const task = (id: string, fields: Partial<Task> = {}): Task => ({
  id,
  title: id,
  notes: "",
  due: "",
  priority: "none",
  listId: "",
  done: false,
  doneAt: 0,
  createdAt: 0,
  ...fields,
});

describe("tâches", () => {
  it("contrôle ce qui est reçu", () => {
    expect(readTask(null)).toBe("Contenu invalide");
    expect(readTask({ title: "  " })).toBe("Un titre est requis");
    expect(
      readTask({ title: " Devis ", due: "2027-02-30", priority: "toString", done: "oui", intrus: 1 })
    ).toEqual({ title: "Devis", notes: "", due: "", priority: "none", listId: "", done: false });
    expect(readTask({ title: "x", due: "2027-02-28", priority: "high" })).toMatchObject({
      due: "2027-02-28",
      priority: "high",
    });
  });

  it("range par échéance, puis priorité, les terminées à la fin", () => {
    const groups = groupTasks(
      [
        task("sans"),
        task("finie", { done: true, due: "2027-01-01", doneAt: 5 }),
        task("loin", { due: "2027-03-01" }),
        task("jour", { due: "2027-01-31" }),
        task("urgente", { due: "2027-01-31", priority: "high" }),
        task("retard", { due: "2027-01-30" }),
        task("demain", { due: "2027-02-01" }),
        task("semaine", { due: "2027-02-07" }),
      ],
      new Date(2027, 0, 31, 23, 30)
    );
    expect(groups.map((g) => [g.label, g.tasks.map((t) => t.id)])).toEqual([
      ["En retard", ["retard"]],
      ["Aujourd'hui", ["urgente", "jour"]],
      ["Demain", ["demain"]],
      ["7 prochains jours", ["semaine"]],
      ["Plus tard", ["loin"]],
      ["Sans échéance", ["sans"]],
      ["Terminées", ["finie"]],
    ]);
  });

  it("filtre par vue, liste et recherche", () => {
    const late = task("a", { due: "2027-01-01", listId: "L" });
    expect(inTaskView(late, "today", "2027-01-02")).toBe(true);
    expect(inTaskView(late, "upcoming", "2027-01-02")).toBe(false);
    expect(inTaskView(task("b"), "today", "2027-01-02")).toBe(false);
    expect(inTaskView(late, "list:L", "2027-01-02")).toBe(true);
    expect(inTaskView(late, "list:", "2027-01-02")).toBe(false);
    expect(inTaskView({ ...late, done: true }, "today", "2027-01-02")).toBe(false);
    expect(matchesTask(task("Préparer l'été"), "ete")).toBe(true);
  });
});
