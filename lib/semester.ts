/**
 * Developer note: Shared project module.
 * File: lib/semester.ts
 */

/** Semester helpers shared by dashboards, exports and the API. */
export function semesterOfSection(
  sectionId: string,
  sections: Array<{ id: string; classId: string }>,
  classes: Array<{ id: string; semester: number }>,
) {
  const section = sections.find((item) => item.id === sectionId);
  const cls = classes.find((item) => item.id === section?.classId);
  return cls?.semester ?? 1;
}

// Helper function `semesterOfDoc`.
export function semesterOfDoc(
  doc: { sectionId?: string; semester?: number },
  sections: Array<{ id: string; classId: string }>,
  classes: Array<{ id: string; semester: number }>,
) {
  if (doc.semester) return doc.semester;
  return doc.sectionId ? semesterOfSection(doc.sectionId, sections, classes) : 1;
}
