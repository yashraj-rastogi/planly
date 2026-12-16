"use client";
import { workspace } from "../lib/v2/config";
import {
  collection,
  documentId,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import { useEffect, useState } from "react";
import { firebaseClient } from "../lib/firebase-client";
export function useBatch(
  pair: string,
  group: string,
  field: string,
  ids: string[],
  owner?: string,
) {
  const key = JSON.stringify([pair, group, field, owner, ids.slice().sort()]);
  const [data, set] = useState<{
    key: string;
    values: Record<string, string>;
    failed: boolean;
  }>();
  useEffect(() => {
    const selected: string[] = JSON.parse(key)[4];
    const values: Record<string, string> = {};
    const stops: (() => void)[] = [];
    let failed = false;
    const emit = () => set({ key, values: { ...values }, failed });
    for (let i = 0; i < selected.length; i += 30) {
      const chunk = selected.slice(i, i + 30);
      const q = query(
        collection(firebaseClient().db, workspace, pair, group),
        where(documentId(), "in", chunk),
        ...(owner ? [where("ownerId", "==", owner)] : []),
      );
      stops.push(
        onSnapshot(
          q,
          (s) => {
            for (const id of chunk) delete values[id];
            for (const d of s.docs) values[d.id] = d.get(field);
            emit();
          },
          () => {
            failed = true;
            emit();
          },
        ),
      );
    }
    return () => stops.forEach((stop) => stop());
  }, [key, pair, group, field, owner]);
  return data?.key === key
    ? data
    : { values: {} as Record<string, string>, failed: false };
}
