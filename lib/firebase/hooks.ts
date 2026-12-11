"use client";



/**
 * Developer note: Firebase client/admin utility (auth, Firestore, mapping).
 * File: lib/firebase/hooks.ts
 */
/**
 * Realtime Firestore hooks.
 * useLiveQuery() subscribes to a query; useLiveDoc() to one document.
 * Components using these re-render automatically on data changes.
 */
import * as React from "react";
import {
  onSnapshot,
  type DocumentData,
  type DocumentReference,
  type DocumentSnapshot,
  type Query,
  type QuerySnapshot,
} from "firebase/firestore";

// React hook `useLiveQuery` (state/lifecycle logic).
export function useLiveQuery<T>(
  queryRef: Query<DocumentData> | null,
  map: (snapshot: QuerySnapshot<DocumentData>) => T,
) {
  const mapRef = React.useRef(map);

  React.useEffect(() => {
    mapRef.current = map;
  }, [map]);

  const [data, setData] = React.useState<T | null>(null);
  const [loading, setLoading] = React.useState(Boolean(queryRef));
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!queryRef) {
      // Resetting to an empty result when the query disappears is intentional.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setData(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubscribe = onSnapshot(
      queryRef,
      (snapshot) => {
        setData(mapRef.current(snapshot));
        setLoading(false);
        setError(null);
      },
      (snapshotError) => {
        setError(snapshotError.message);
        setLoading(false);
      },
    );

    return unsubscribe;
  }, [queryRef]);

  return { data, loading, error };
}

// React hook `useLiveQueries` (state/lifecycle logic).
export function useLiveQueries<T>(
  queryRefs: Query<DocumentData>[] | null,
  map: (snapshot: QuerySnapshot<DocumentData>) => T[],
) {
  const mapRef = React.useRef(map);

  React.useEffect(() => {
    mapRef.current = map;
  }, [map]);

  const [data, setData] = React.useState<T[] | null>(null);
  const [loading, setLoading] = React.useState(Boolean(queryRefs?.length));
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!queryRefs || queryRefs.length === 0) {
      // Resetting to an empty result when the queries disappear is intentional.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setData([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const chunks = new Map<number, T[]>();

    const unsubscribe = queryRefs.map((queryRef, index) =>
      onSnapshot(
        queryRef,
        (snapshot) => {
          chunks.set(index, mapRef.current(snapshot));
          setData(queryRefs.flatMap((_, chunkIndex) => chunks.get(chunkIndex) ?? []));
          setLoading(false);
          setError(null);
        },
        (snapshotError) => {
          setError(snapshotError.message);
          setLoading(false);
        },
      ),
    );

    return () => unsubscribe.forEach((stop) => stop());
  }, [queryRefs]);

  return { data, loading, error };
}

// React hook `useLiveDoc` (state/lifecycle logic).
export function useLiveDoc<T>(
  docRef: DocumentReference<DocumentData> | null,
  map: (snapshot: DocumentSnapshot<DocumentData>) => T | null,
) {
  const mapRef = React.useRef(map);

  React.useEffect(() => {
    mapRef.current = map;
  }, [map]);

  const [data, setData] = React.useState<T | null>(null);
  const [loading, setLoading] = React.useState(Boolean(docRef));
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!docRef) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setData(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubscribe = onSnapshot(
      docRef,
      (snapshot) => {
        setData(mapRef.current(snapshot));
        setLoading(false);
        setError(null);
      },
      (snapshotError) => {
        setError(snapshotError.message);
        setLoading(false);
      },
    );

    return unsubscribe;
  }, [docRef]);

  return { data, loading, error };
}
