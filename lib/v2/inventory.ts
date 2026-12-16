// Read-only preflight for a complete v1 inventory. Never log the source data.
// Archives keep their source namespace even if a routine repeats a task ID.
type Row = {
  pairId: string;
  collection: "days" | "tasks" | "taskTitles" | "commitments" | "backlog";
  id: string;
  data: Record<string, unknown>;
};
type Owner = {
  uid: string;
  deleting: boolean;
  activePair: string | null;
  archivedPairs: string[];
};
const safe = (value: unknown): value is string =>
  typeof value === "string" && /^[\w-]{1,128}$/.test(value);
const collections = new Set(["days","tasks","taskTitles","commitments","backlog"]);

export function inventory(owner: Owner, rows: Row[]) {
  if (!safe(owner.uid) || typeof owner.deleting !== "boolean") throw Error("Invalid owner");
  if (owner.deleting) return {state:"skip-deletion", entries:[], issues:[]} as const;
  const sources = new Set(owner.archivedPairs);
  if (owner.activePair) sources.add(owner.activePair);
  const seen = new Map<string,Row>();
  const issues = new Set<string>();
  const dates = new Set<string>();
  const entries: {source:string; destination:string; archived:boolean}[] = [];
  for (const row of rows) {
    if (!sources.has(row.pairId) || row.data.ownerId !== owner.uid) continue;
    const {pairId,collection,id,data} = row;
    if (!safe(pairId) || !safe(id) || !collections.has(collection)) {
      issues.add("invalid-path"); continue;
    }
    const path = pairId+"/"+collection+"/"+id;
    if (seen.has(path)) { issues.add("duplicate-source"); continue; }
    seen.set(path,row);
    const date = collection === "backlog" ? data.originalDate : data.date;
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10)!==date)
      issues.add("invalid-date");
    if (collection === "days") {
      if (dates.has(String(date))) issues.add("overlapping-days");
      dates.add(String(date));
    }
    if (data.proofPhoto || data.proofUrl) issues.add("legacy-proof");
    entries.push({source:"pairs/"+path,
      destination:"users/"+owner.uid+"/imports/"+path,
      archived:pairId!==owner.activePair});
  }
  for (const {pairId,collection,id,data} of seen.values()) {
    const find = (group:string,key:string) => seen.get(pairId+"/"+group+"/"+key)?.data;
    if (collection==="tasks" && data.status!=="skipped" &&
        find("taskTitles",id)?.date!==data.date) issues.add("missing-private-title");
    if (collection==="taskTitles" && find("tasks",id)?.date!==data.date)
      issues.add("orphan-title");
    if (collection==="backlog" && (data.sourceTaskId!==id ||
        find("tasks",id)?.date!==data.originalDate)) issues.add("broken-backlog");
    if (collection==="commitments" && !find("days",id)?.committedAt)
      issues.add("orphan-commitment");
    if (collection!=="days" || !data.committedAt) continue;
    const ids = data.originalIds;
    const snapshot = find("commitments",id);
    const originals = snapshot?.originals;
    if (!Array.isArray(ids) || !ids.length || ids.length!==data.totalCount ||
        new Set(ids).size!==ids.length || snapshot?.date!==data.date ||
        !Array.isArray(originals) || originals.length!==ids.length ||
        ids.some((key,i)=>!safe(key) || originals[i]?.id!==key ||
          find("tasks",key)?.date!==data.date)) {
      issues.add("invalid-commitment"); continue;
    }
    if (ids.filter(key=>find("tasks",key)?.status==="done").length!==data.doneCount)
      issues.add("score-mismatch");
  }
  return {state:issues.size?"review":"checked",
    entries:entries.sort((a,b)=>a.source<b.source?-1:a.source>b.source?1:0),
    issues:[...issues].sort()};
}
