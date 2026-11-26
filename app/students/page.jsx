// app/students/page.jsx
// CR view of the class roster. Editing is limited to the HOD and TG.
'use client';
import { useMemo, useDeferredValue, useState } from 'react';
import { byRoll } from '@/lib/sort';
import { useCRDashboard, useToast, authLoadingScreen } from '@/lib/useCRDashboard';
import AppShell from '../components/AppShell';

const field =
  'w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-3 text-sm focus:outline-none focus:border-cyan-500 text-slate-100 placeholder:text-slate-500';

export default function StudentsPage() {
  const { user, loadingAuth, role, students, crData } = useCRDashboard();
  const { toast } = useToast();
  const [listSearch, setListSearch] = useState('');
  const deferredListSearch = useDeferredValue(listSearch);

  const sortedStudentsList = useMemo(
    () => Object.entries(students).sort(byRoll),
    [students],
  );

  const visibleStudents = useMemo(() => {
    const q = deferredListSearch.trim().toLowerCase();
    if (!q) return sortedStudentsList;
    return sortedStudentsList.filter(
      ([, s]) =>
        String(s.name || '').toLowerCase().includes(q) ||
        String(s.rollNumber || '').toLowerCase().includes(q),
    );
  }, [sortedStudentsList, deferredListSearch]);

  if (loadingAuth) return authLoadingScreen;
  if (!user) return null;
  if (role && role !== 'cr') return null;

  const sectionLabel = crData?.section ? `Section ${crData.section}` : 'Your section';

  return (
    <AppShell
      title="My students"
      subtitle={crData ? `${crData.branch} · ${sectionLabel} · view only` : 'View only'}
      toast={toast}
    >
      <section className="bg-slate-900 border border-cyan-500/30 rounded-2xl p-4 sm:p-5">
        <p className="text-sm font-semibold text-cyan-300">View-only student list</p>
        <p className="text-xs text-slate-400 mt-1">
          Your HOD or Teacher Guardian manages this roster. Ask them to add, edit
          or remove a student.
        </p>
      </section>

      <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-base sm:text-lg font-semibold text-slate-200">
            Enrolled students ({sortedStudentsList.length})
          </h2>
          <span className="text-xs text-slate-500">One list for Semesters 1-8</span>
        </div>

        {sortedStudentsList.length === 0 ? (
          <div className="text-center py-10">
            <p className="text-sm font-semibold text-slate-300">No students yet</p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Once your HOD or TG adds students to {sectionLabel}, they will appear
              here and in the attendance page.
            </p>
          </div>
        ) : (
          <>
            <input
              type="search"
              placeholder="Search by name or roll number"
              value={listSearch}
              onChange={(e) => setListSearch(e.target.value)}
              className={`${field} mb-3`}
            />

            <ul className="divide-y divide-slate-800/70 border border-slate-800 rounded-xl lg:max-h-[30rem] lg:overflow-y-auto">
              {visibleStudents.length === 0 ? (
                <li className="p-4 text-sm text-slate-500 text-center">
                  No student matches your search.
                </li>
              ) : (
                visibleStudents.map(([id, s]) => (
                  <li
                    key={id}
                    className="flex items-center justify-between gap-3 px-3.5 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-100 truncate">
                        {s.name}
                      </p>
                      <p className="text-xs font-mono text-cyan-400">
                        {s.rollNumber}
                      </p>
                    </div>
                  </li>
                ))
              )}
            </ul>
          </>
        )}
      </section>
    </AppShell>
  );
}
