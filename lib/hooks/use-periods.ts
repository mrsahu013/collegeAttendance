"use client";

import { useMemo } from "react";
import { collection, query, where } from "firebase/firestore";

import { db } from "@/lib/firebase/client";
import { useLiveQuery } from "@/lib/firebase/hooks";
import { mapPeriod } from "./mappers";

export function usePeriods(sectionId: string | null) {
  const q = useMemo(
    () =>
      sectionId
        ? query(collection(db, "periods"), where("sectionId", "==", sectionId))
        : null,
    [sectionId],
  );
  return useLiveQuery(q, (snap) =>
    snap.docs
      .map((doc) => mapPeriod(doc.id, doc.data()))
      .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)),
  );
}
