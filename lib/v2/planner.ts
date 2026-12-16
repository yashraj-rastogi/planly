// Pure domain layer. The future server adapter must derive ownerId from auth
// and today's date from the owner's timezone, then persist atomically.
export function validId(id: string) {
  return typeof id === "string" && /^[\w-]{1,128}$/.test(id);
}

export function validDate(date: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().slice(0,10) === date;
}

type Task = {
  id: string;
  title: string;
  done: boolean;
  titleVisible: boolean;
};
export type PersonalDay = {
  ownerId: string;
  date: string;
  revision: number;
  tasks: readonly Task[];
  originals: readonly Task[] | null;
};
type Action =
  | { kind: "add"; id: string; title: string }
  | { kind: "edit"; id: string; title: string }
  | { kind: "tick"; id: string; done: boolean }
  | { kind: "commit" };

export function startDay(ownerId: string, date: string): PersonalDay {
  if (!validId(ownerId) || !validDate(date)) throw Error("Invalid owner or date");
  return {ownerId, date, revision: 0, tasks: [], originals: null};
}

export function apply(day: PersonalDay, actor: string, today: string,
  expectedRevision: number, action: Action): PersonalDay {
  if (actor !== day.ownerId) throw Error("Wrong owner");
  if (today !== day.date) throw Error("Day closed");
  if (expectedRevision !== day.revision) throw Error("Stale plan");
  const next = {...day, revision: day.revision + 1};
  if (action.kind === "commit") {
    if (day.originals || !day.tasks.length) throw Error("Cannot commit");
    return {...next, originals: day.tasks.map(t => ({...t}))};
  }
  if (!validId(action.id)) throw Error("Invalid task");
  const task = day.tasks.find(t => t.id === action.id);
  if (action.kind === "tick") {
    if (!task || typeof action.done !== "boolean" || task.done === action.done)
      throw Error("Invalid completion");
    return {...next, tasks: day.tasks.map(t => t === task ? {...t, done: action.done} : t)};
  }
  const title = action.title.trim();
  if (!title || title.length > 120) throw Error("Invalid title");
  if (action.kind === "add") {
    if (task) throw Error("Duplicate task");
    return {...next, tasks: [...day.tasks, {id:action.id,title,done:false,titleVisible:false}]};
  }
  if (!task || action.kind !== "edit") throw Error("Unknown task");
  return {...next, tasks:day.tasks.map(t => t === task ? {...t,title} : t)};
}

export function progress(day: PersonalDay) {
  if (!day.originals) return null;
  const ids = new Set(day.originals.map(t => t.id));
  let doneCount = 0, extraDone = 0;
  for (const task of day.tasks) {
    if (!task.done) continue;
    if (ids.has(task.id)) doneCount++;
    else extraDone++;
  }
  return {totalCount:ids.size,doneCount,extraDone};
}
