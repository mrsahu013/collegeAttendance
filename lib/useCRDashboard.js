// lib/useCRDashboard.js
"use client";
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
} from "react";
import { useRouter, usePathname } from "next/navigation";
import { auth, db } from "./firebase";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { ref, get, child, update, set } from "firebase/database";
import { MAX_SEMESTER } from "./config";
import { ensureUserId } from "./userId";
import { organizeAttendance, flattenRoster } from "./attendanceData";
import { classKeyFor, deptKeyFor } from "./roles";

// Pages that manage their own auth. The provider never redirects or loads data here.
const PUBLIC_PATHS = [
  "/login",
  "/register",
  "/forgot-password",
  "/privacy",
  "/contact",
  "/admin",
];

const isPublicPath = (pathname) =>
  PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"));

const DISMISSED_KEY = "dismissedAnnouncement";
const SEMESTER_KEY = "ms_semester";

const CR_PATHS = ["/", "/students", "/progress", "/profile", "/delete-account"];
const HOD_PATHS = ["/branch", "/class", "/account"];
const TG_PATHS = ["/team", "/class", "/account"];

const matchesPath = (list, pathname) =>
  list.some((p) =>
    p === "/" ? pathname === "/" : pathname === p || pathname.startsWith(p + "/"),
  );

const adminEmail = () =>
  (process.env.NEXT_PUBLIC_MASTER_ADMIN_EMAIL || "").toLowerCase();

const isAdminUser = (user) =>
  !!adminEmail() &&
  !!user?.email &&
  user.email.toLowerCase() === adminEmail();

// ---------- Toast ----------
export function useToast() {
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  const showToast = useCallback((message, type = "success") => {
    setToast({ message, type });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  return { toast, showToast };
}

// ---------- Context ----------
const DashboardContext = createContext(null);

export function CRDashboardProvider({ children }) {
  const router = useRouter();
  const pathname = usePathname() || "";
  const isProtected = !isPublicPath(pathname);

  const [user, setUser] = useState(null);
  const [authResolved, setAuthResolved] = useState(false);
  const [role, setRole] = useState(null); // admin | hod | tg | cr
  const [staff, setStaff] = useState(null);

  const [crData, setCrData] = useState(null);
  const [students, setStudents] = useState({});
  const [historyTree, setHistoryTree] = useState({});
  const [announcement, setAnnouncement] = useState(null);
  const [dismissedTs, setDismissedTs] = useState(() => {
    if (typeof window === "undefined") return 0;
    try {
      return Number(localStorage.getItem(DISMISSED_KEY)) || 0;
    } catch {
      return 0;
    }
  });
  const [semester, setSemesterState] = useState(1);

  const [loadedUid, setLoadedUid] = useState(null);
  const [loadError, setLoadError] = useState(null);

  const uidRef = useRef(null);
  const loadToken = useRef(0);
  const loadingUidRef = useRef(null);

  // ----- Auth listener -----
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      const nextUid = currentUser ? currentUser.uid : null;

      if (uidRef.current !== nextUid) {
        uidRef.current = nextUid;
        loadToken.current++;
        loadingUidRef.current = null;
        setCrData(null);
        setStaff(null);
        setRole(null);
        setStudents({});
        setHistoryTree({});
        setAnnouncement(null);
        setLoadedUid(null);
        setLoadError(null);
      }

      setUser(currentUser);
      setAuthResolved(true);
    });
    return () => unsubscribe();
  }, []);

  // ----- Load everything in one parallel round trip -----
  const load = useCallback(
    async (currentUser) => {
      const uid = currentUser.uid;
      const token = ++loadToken.current;
      loadingUidRef.current = uid;
      setLoadError(null);
      const adminUser = isAdminUser(currentUser);

      try {
        const dbRef = ref(db);
        const [staffSnap, crSnap, annSnap] = await Promise.all([
          get(child(dbRef, `staff/${uid}`)).catch(() => null),
          get(child(dbRef, `users/${uid}`)),
          get(child(dbRef, "announcements/global")).catch(() => null),
        ]);

        if (token !== loadToken.current) return;

        // ----- Staff account (HOD / TG) -----
        if (staffSnap && staffSnap.exists()) {
          const staffData = staffSnap.val();
          if (staffData.active === false) {
            await signOut(auth).catch(() => {});
            return;
          }
          setStaff({ ...staffData, uid });
          setRole(adminUser ? "admin" : staffData.role);
          setCrData(null);
          setStudents({});
          setHistoryTree({});
          setAnnouncement(annSnap && annSnap.exists() ? annSnap.val() : null);
          setLoadedUid(uid);
          return;
        }

        setStaff(null);

        const hasCrProfile = crSnap.exists() && !!crSnap.val().tgName;
        if (!hasCrProfile) {
          if (adminUser) {
            // Admin without a CR profile: the admin panel is their home.
            setRole("admin");
            setCrData(null);
            setStudents({});
            setHistoryTree({});
            setLoadedUid(uid);
            return;
          }
          setRole("cr");
          router.replace("/register");
          return;
        }

        setRole("cr");

        let profile = crSnap.val();
        const classId = profile.classId || uid;

        // Existing CRs predate department scoping: fill it once.
        if (!profile.deptKey) {
          const deptKey = deptKeyFor(profile.collegeName, profile.branch);
          const classKey = classKeyFor(deptKey, profile.section);
          try {
            await update(ref(db, `users/${uid}`), { deptKey, classKey });
          } catch (err) {
            console.error("Could not save department key", err);
          }
          if (token !== loadToken.current) return;
          profile = { ...profile, deptKey, classKey };
        }

        // Legacy CRs become their own class record (classId === uid) without
        // moving any students or attendance.
        if (!profile.classId) {
          try {
            await update(ref(db, `users/${uid}`), { classId });
          } catch (err) {
            console.error("Could not save class id", err);
          }
          if (token !== loadToken.current) return;
          profile = { ...profile, classId };
        }

        // Only a legacy class still needs its indexes from the client. New
        // classes are indexed by the server when they are created.
        if (classId === uid) {
          if (profile.deptKey) {
            set(ref(db, `deptClasses/${profile.deptKey}/${classId}`), true).catch(
              () => {},
            );
          }
          if (profile.tgUid) {
            set(ref(db, `tgClasses/${profile.tgUid}/${classId}`), true).catch(
              () => {},
            );
          }
        }

        if (!profile.userId) {
          try {
            profile = { ...profile, userId: await ensureUserId(uid) };
          } catch (idErr) {
            console.error("Could not allocate user ID", idErr);
          }
          if (token !== loadToken.current) return;
        }

        const [studentsSnap, attSnap] = await Promise.all([
          get(child(dbRef, `students/${classId}`)),
          get(child(dbRef, `attendance/${classId}`)),
        ]);
        if (token !== loadToken.current) return;

        let rawStudents = studentsSnap.exists() ? studentsSnap.val() : {};
        if (Object.keys(rawStudents).some((k) => /^sem[1-8]$/.test(k))) {
          rawStudents = flattenRoster(rawStudents);
          // Only HOD/TG may rewrite a legacy roster. A CR just reads the
          // flattened copy, so a denied write is not an error.
          set(ref(db, `students/${classId}`), rawStudents).catch(() => {});
        }

        const rawAtt = attSnap.exists() ? attSnap.val() : {};
        const { hist, cleanup } = organizeAttendance(classId, rawAtt);
        if (Object.keys(cleanup).length) {
          update(ref(db), cleanup).catch((e) =>
            console.error("Cleanup failed", e),
          );
        }

        let initialSem = 0;
        try {
          const stored = Number(localStorage.getItem(SEMESTER_KEY)) || 0;
          if (stored >= 1 && stored <= MAX_SEMESTER) initialSem = stored;
        } catch {}
        if (!initialSem) {
          const p = Number(profile.semester);
          initialSem = p >= 1 && p <= MAX_SEMESTER ? p : 1;
        }

        setCrData(profile);
        setStudents(rawStudents);
        setHistoryTree(hist);
        setAnnouncement(annSnap && annSnap.exists() ? annSnap.val() : null);
        setSemesterState(initialSem);
        setLoadedUid(uid);
      } catch (err) {
        if (token !== loadToken.current) return;
        console.error(err);
        setLoadError(err);
        setLoadedUid(uid);
      } finally {
        if (token === loadToken.current) loadingUidRef.current = null;
      }
    },
    [router],
  );

  // ----- Fetch after auth / route changes -----
  useEffect(() => {
    if (!authResolved) return;

    if (!user) {
      if (isProtected) router.replace("/login");
      return;
    }

    if (!isProtected) return;
    if (loadedUid === user.uid) return;
    if (loadingUidRef.current === user.uid) return;

    load(user);
  }, [authResolved, user, isProtected, loadedUid, load, router]);

  // ----- Keep each role on its own pages -----
  useEffect(() => {
    if (!authResolved || !user || loadedUid !== user.uid) return;
    if (isPublicPath(pathname)) return;

    if (role === "admin") {
      if (pathname !== "/admin") router.replace("/admin");
      return;
    }
    if (role === "hod" && !matchesPath(HOD_PATHS, pathname)) {
      router.replace("/branch");
      return;
    }
    if (role === "tg" && !matchesPath(TG_PATHS, pathname)) {
      router.replace("/team");
      return;
    }
    if (role === "cr" && !matchesPath(CR_PATHS, pathname)) {
      router.replace("/");
    }
  }, [authResolved, user, loadedUid, pathname, role, router]);

  // ----- Actions -----
  const selectSemester = useCallback((next) => {
    if (!next || next < 1 || next > MAX_SEMESTER) return;
    setSemesterState(next);
    try {
      localStorage.setItem(SEMESTER_KEY, String(next));
    } catch {}
  }, []);

  const updateProfile = useCallback(
    async (fields) => {
      if (!user) throw new Error("Not signed in");
      await update(ref(db, `users/${user.uid}`), fields);
      setCrData((prev) => ({ ...prev, ...fields }));
    },
    [user],
  );

  const dismissAnnouncement = useCallback(() => {
    if (!announcement?.timestamp) return;
    try {
      localStorage.setItem(DISMISSED_KEY, String(announcement.timestamp));
    } catch {}
    setDismissedTs(announcement.timestamp);
  }, [announcement]);

  const reload = useCallback(() => {
    if (user) return load(user);
  }, [user, load]);

  const showAnnouncement = !!(
    announcement?.message && announcement.timestamp > dismissedTs
  );

  const loadingAuth =
    !authResolved || (isProtected && (!user || loadedUid !== user.uid));

  const value = useMemo(
    () => ({
      user,
      loadingAuth,
      loadError,
      role,
      staff,
      isAdmin: isAdminUser(user),
      crData,
      students,
      setStudents,
      historyTree,
      setHistoryTree,
      announcement,
      showAnnouncement,
      dismissAnnouncement,
      semester,
      selectSemester,
      updateProfile,
      reload,
    }),
    [
      user,
      loadingAuth,
      loadError,
      role,
      staff,
      crData,
      students,
      historyTree,
      announcement,
      showAnnouncement,
      dismissAnnouncement,
      semester,
      selectSemester,
      updateProfile,
      reload,
    ],
  );

  return (
    <DashboardContext.Provider value={value}>
      {children}
    </DashboardContext.Provider>
  );
}

export function useCRDashboard() {
  const ctx = useContext(DashboardContext);
  if (!ctx) {
    throw new Error("useCRDashboard must be used inside <CRDashboardProvider>");
  }
  return ctx;
}

// Simple loading screen shared by pages
export const authLoadingScreen = (
  <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center font-sans">
    <div className="text-center">
      <div className="w-8 h-8 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
      <p className="text-slate-400 text-sm">Loading your dashboard...</p>
    </div>
  </div>
);
