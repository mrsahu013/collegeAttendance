"use client";



/**
 * Developer note: Dashboard page (client component) rendered inside DashboardShell.
 * File: app/(dashboard)/hod/sections/[id]/page.tsx
 */
/**
 * HOD section detail (read-only).
 * Route param id -> section doc -> class doc -> students + assigned TGs.
 * Uses Firestore live hooks; no API mutations here.
 */
import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { collection, doc, query, where } from "firebase/firestore";
import { ArrowLeft, CalendarCheck, GraduationCap, UserCog, Users } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/lib/firebase/client";
import { useLiveDoc, useLiveQuery } from "@/lib/firebase/hooks";
import { mapSection, mapStudent, mapUser, mapClass } from "@/lib/hooks/mappers";

// Helper function `HodSectionDetailPage`.
export default function HodSectionDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const sectionId = String(params?.id ?? "");

  const sectionRef = React.useMemo(() => (sectionId ? doc(db, "sections", sectionId) : null), [sectionId]);
  const sectionLive = useLiveDoc(sectionRef, (snap) => (snap.exists() ? mapSection(snap.id, snap.data()) : null));
  const section = sectionLive.data;

  const classId = section?.classId ?? null;
  const classRef = React.useMemo(() => (classId ? doc(db, "classes", classId) : null), [classId]);
  const classLive = useLiveDoc(classRef, (snap) => (snap.exists() ? mapClass(snap.id, snap.data()) : null));

  const studentsQuery = React.useMemo(
    () => (sectionId ? query(collection(db, "students"), where("sectionId", "==", sectionId)) : null),
    [sectionId],
  );
  const studentsLive = useLiveQuery(studentsQuery, (snap) =>
    snap.docs.map((d) => mapStudent(d.id, d.data())).sort((a, b) => a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true })),
  );
  const students = studentsLive.data ?? [];

  const usersLive = useLiveQuery(React.useMemo(() => query(collection(db, "users")), []), (snap) =>
    snap.docs.map((d) => mapUser(d.id, d.data())),
  );
  const users = usersLive.data ?? [];

  const tgUids = section?.tgUids ?? [];
  const crUids = section?.crUids ?? [];
  const tgs = tgUids.map((uid) => users.find((u) => u.uid === uid)).filter(Boolean);
  const crs = crUids.map((uid) => users.find((u) => u.uid === uid)).filter(Boolean);

  const loading = sectionLive.loading || studentsLive.loading;
  const sectionName = section?.name ?? sectionId;
  const className = classLive.data?.name ?? "Class";

  if (loading && !section) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Button variant="outline" size="sm" onClick={() => router.push("/hod?tab=classes")}>
        <ArrowLeft className="size-4" /> Back to classes
      </Button>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <GraduationCap className="size-4" /> {className} · {sectionName}
          </CardTitle>
          <CardDescription>{students.length} students · {tgs.length} TG · {crs.length} CR · v status {section?.status ?? "—"}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <Card className="p-4">
            <p className="flex items-center gap-1.5 text-sm font-semibold"><UserCog className="size-4" /> Teacher Guardian (TG)</p>
            {tgs.length === 0 ? <p className="mt-1 text-xs text-muted-foreground">No TG assigned.</p> : (
              <div className="mt-2 space-y-2">
                {tgs.map((tg) => tg && (
                  <div key={tg.uid} className="rounded-lg border p-2">
                    <p className="text-sm font-medium">{tg.name}</p>
                    <p className="text-[11px] text-muted-foreground">{tg.username} · {tg.status}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
          <Card className="p-4">
            <p className="flex items-center gap-1.5 text-sm font-semibold"><CalendarCheck className="size-4" /> Class Representative (CR)</p>
            {crs.length === 0 ? <p className="mt-1 text-xs text-muted-foreground">No CR assigned.</p> : (
              <div className="mt-2 space-y-2">
                {crs.map((cr) => cr && (
                  <div key={cr.uid} className="rounded-lg border p-2">
                    <p className="text-sm font-medium">{cr.name}</p>
                    <p className="text-[11px] text-muted-foreground">{cr.username} · {cr.status}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Users className="size-4" /> Students ({students.length})</CardTitle>
          <CardDescription>Roster for this section.</CardDescription>
        </CardHeader>
        <CardContent>
          {students.length === 0 ? (
            <p className="text-sm text-muted-foreground">No students in this section.</p>
          ) : (
            <div className="space-y-2">
              {students.map((student) => (
                <div key={student.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{student.name}</p>
                    <p className="text-[11px] text-muted-foreground">Roll {student.rollNumber} · {student.username}</p>
                  </div>
                  <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">{student.status}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
