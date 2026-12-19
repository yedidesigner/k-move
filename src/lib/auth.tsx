import { canEnterQuestDevelopment, questPreviewOnly } from "@/quest/lib/development-access";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { getSupabase, isSupabaseConfigured, signOutSupabase } from "./supabase";
import { setTestCourseSession } from "./course-data";
import { isTemporaryStudentPin } from "./student-pin";
import {
  buildDemoUser,
  getActivePreviewDemoPersona,
  isPreviewDemoAllowed,
  PREVIEW_DEMO_ACCOUNTS,
  setActivePreviewDemoPersona,
  type PreviewDemoPersona,
} from "./preview-demo";

export type AuthStatus = "loading" | "notConfigured" | "signedOut" | "student" | "instructor" | "error";
export type StudentPreviewTrack = "K" | "T" | "C";

interface AuthState {
  status: AuthStatus;
  canChooseView: boolean;
  canUseDailyFeed: boolean;
  canUseQuest: boolean;
  isStudentPreview: boolean;
  studentPreviewTrack: StudentPreviewTrack | null;
  isPreviewDemo: boolean;
  previewDemoPersona: PreviewDemoPersona | null;
  user: User | null;
  errorDetail: string | null;
  needsPinSetup: boolean;
  isPasswordRecovery: boolean;
  hasClassroomAccount: boolean;
  hasCourseEnrollment: boolean;
  signIn: (loginId: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  enterPreviewDemo: (persona: PreviewDemoPersona) => void;
}

const Ctx = createContext<AuthState | null>(null);
export const instructorViewKey = "kmove-instructor-view";

function clearInstructorView() {
  try {
    window.sessionStorage.removeItem(instructorViewKey);
  } catch {
    // Storage may be disabled in the browser.
  }
}

function normalizeLoginId(loginId: string) {
  return loginId.trim().normalize("NFKC").toLocaleLowerCase("ko-KR");
}

function validateCredentials(loginId: string, password: string) {
  const normalizedId = normalizeLoginId(loginId);
  if (normalizedId.length < 2 || normalizedId.length > 30) throw new Error("auth/invalid-login-id");
  if (!/^\d{4}$/.test(password)) throw new Error("auth/invalid-pin");
  return normalizedId;
}

async function internalCredentials(loginId: string, password: string) {
  const normalizedId = validateCredentials(loginId, password);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(normalizedId));
  const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  // The UI uses a four-digit PIN. Add an app-specific prefix before sending it
  // to Supabase Auth so it satisfies the provider's password length policy.
  return { normalizedId, email: `${hash}@login.kmove.local`, password: `Kmove:${password}` };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [feedMemberId, setFeedMemberId] = useState<string | null>(null);
  const [questMemberId, setQuestMemberId] = useState<string | null>(null);
  const [courseStudentId, setCourseStudentId] = useState<string | null>(null);
  const [viewOwner, setViewOwner] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [needsPinSetup, setNeedsPinSetup] = useState(false);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const [classroomAccountId, setClassroomAccountId] = useState<string | null>(null);
  const [demoPersona, setDemoPersona] = useState<PreviewDemoPersona | null>(null);

  const applyDemoPersona = useCallback((persona: PreviewDemoPersona | null) => {
    if (!isPreviewDemoAllowed()) return;
    clearInstructorView();
    setActivePreviewDemoPersona(persona);
    setDemoPersona(persona);
    if (!persona) {
      setUser(null);
      setFeedMemberId(null);
      setQuestMemberId(null);
      setCourseStudentId(null);
      setClassroomAccountId(null);
      setViewOwner(null);
      setNeedsPinSetup(false);
      setStatus("notConfigured");
      return;
    }
    const info = PREVIEW_DEMO_ACCOUNTS[persona];
    const demoUser = buildDemoUser(persona);
    setTestCourseSession(false);
    setUser(demoUser);
    setErrorDetail(null);
    setNeedsPinSetup(false);
    setIsPasswordRecovery(false);
    setFeedMemberId(demoUser.id);
    setQuestMemberId(demoUser.id);
    setCourseStudentId(info.role === "student" ? demoUser.id : null);
    setClassroomAccountId(persona === "multi_student" ? demoUser.id : null);
    setViewOwner(info.role === "instructor" ? demoUser.id : null);
    setStatus(info.role);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      if (questPreviewOnly) {
        setErrorDetail("Quest 로그인 설정을 확인해 주세요.");
        setStatus("error");
        return;
      }
      const saved = getActivePreviewDemoPersona();
      if (saved) {
        applyDemoPersona(saved);
      } else {
        setStatus("notConfigured");
      }
      return;
    }
    const supabase = getSupabase();
    let active = true;
    let generation = 0;
    let verifiedUserId: string | null = null;
    let verifiedRole: "student" | "instructor" | null = null;
    let passwordRecoveryUserId: string | null = null;
    const timers = new Set<number>();

    const applyUser = (nextUser: User | null) => {
      if (!active) return;
      const request = ++generation;
      setTestCourseSession(nextUser?.app_metadata?.["kmove_classroom_test"] === true);
      setUser(nextUser);
      setErrorDetail(null);
      if (!nextUser) {
        setFeedMemberId(null);
        setQuestMemberId(null);
        setCourseStudentId(null);
        setNeedsPinSetup(false);
        setClassroomAccountId(null);
        setIsPasswordRecovery(false);
        verifiedUserId = null;
        verifiedRole = null;
        setViewOwner(null);
        setStatus("signedOut");
        return;
      }
      const externalType = nextUser.app_metadata?.["kmove_external_type"];
      const recoveryRequired = nextUser.id === passwordRecoveryUserId
        && (externalType === "guest" || externalType === "private");
      setIsPasswordRecovery(recoveryRequired);
      if (recoveryRequired) setNeedsPinSetup(true);
      // Keep same-account refreshes mounted (including password verification).
      // A different account must wait for its own verified role.
      if (verifiedUserId === nextUser.id && verifiedRole) {
        setStatus(verifiedRole);
      } else {
        setNeedsPinSetup(recoveryRequired);
        verifiedUserId = null;
        verifiedRole = null;
        setStatus("loading");
      }
      // Keep Supabase queries outside its auth callback to avoid auth-lock deadlocks.
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        void (async () => {
          if (!active || request !== generation) return;
          try {
            const { data, error } = await supabase
              .from("kmove_profiles")
              .select(
                "role,username,kmove_enrollments(student_type,status),kmove_classroom_accounts(is_test,enabled)",
              )
              .eq("id", nextUser.id)
              .maybeSingle();
            if (!active || request !== generation) return;
            if (error || !data || !["student", "instructor"].includes(data.role)) {
              verifiedUserId = null;
              verifiedRole = null;
              setErrorDetail(error?.message ?? "계정 권한을 확인하지 못했습니다.");
              setStatus("error");
              return;
            }
            let setupRequired = false;
            const classroomAccount = Array.isArray(data.kmove_classroom_accounts)
              ? data.kmove_classroom_accounts[0]
              : data.kmove_classroom_accounts;
            setTestCourseSession(classroomAccount?.is_test === true);
            setClassroomAccountId(data.role === "student" && classroomAccount ? nextUser.id : null);
            if (data.role === "student" && classroomAccount) {
              const { data: needsSetup, error: setupError } = await supabase.rpc(
                "kmove_classroom_needs_pin",
              );
              if (!active || request !== generation) return;
              if (setupError || typeof needsSetup !== "boolean") {
                throw new Error("비밀번호 설정 상태를 확인하지 못했습니다. 다시 시도해 주세요.");
              }
              setupRequired = needsSetup;
            }
            if (data.role === "student" && (externalType === "guest" || externalType === "private")) {
              const { data: needsSetup, error: setupError } = await supabase.rpc("kmove_tutoring_needs_pin");
              if (!active || request !== generation) return;
              // A failed lookup must never grant access with an unverified
              // temporary-PIN state. USER_UPDATED repeats this check after setup.
              if (setupError || typeof needsSetup !== "boolean") {
                throw new Error("비밀번호 설정 상태를 확인하지 못했습니다. 다시 시도해 주세요.");
              }
              setupRequired = setupRequired || needsSetup || recoveryRequired;
            }
            let enrollment = Array.isArray(data.kmove_enrollments)
              ? data.kmove_enrollments[0] : data.kmove_enrollments;
            if (data.role === "student" && classroomAccount?.is_test && !setupRequired) {
              const { data: testEnrollment, error: enrollmentError } = await supabase
                .from("kmove_test_enrollments")
                .select("student_type,status")
                .eq("user_id", nextUser.id)
                .maybeSingle();
              if (!active || request !== generation) return;
              if (enrollmentError) throw new Error("테스트 수강 정보를 불러오지 못했습니다.");
              enrollment = testEnrollment ?? undefined;
            }
            setQuestMemberId(
              data.role === "student" &&
                !setupRequired &&
                data.username === "수강생K" &&
                classroomAccount?.is_test === true &&
                classroomAccount.enabled === true &&
                enrollment?.student_type === "regular" &&
                enrollment?.status === "active"
                ? nextUser.id
                : null,
            );
            setCourseStudentId(data.role === "student" && enrollment ? nextUser.id : null);
            const { data: feedMember, error: feedError } = setupRequired || questPreviewOnly
              ? { data: false, error: null }
              : await supabase.rpc("kmove_can_use_daily_feed");
            if (!active || request !== generation) return;
            setFeedMemberId(!feedError && feedMember === true ? nextUser.id : null);
            setViewOwner(data.role === "instructor" && data.username === "강예지" ? nextUser.id : null);
            setNeedsPinSetup(setupRequired);
            verifiedUserId = nextUser.id;
            verifiedRole = data.role === "instructor" ? "instructor" : "student";
            setStatus(verifiedRole);
          } catch (error) {
            if (!active || request !== generation) return;
            verifiedUserId = null;
            verifiedRole = null;
            setErrorDetail(error instanceof Error ? error.message : "계정 권한을 확인하지 못했습니다.");
            setStatus("error");
          }
        })();
      }, 0);
      timers.add(timer);
    };

    const initialGeneration = generation;
    void supabase.auth.getSession().then(({ data, error }) => {
      // A newer sign-in/sign-out event always wins over initial session hydration.
      if (!active || generation !== initialGeneration) return;
      if (error) {
        setErrorDetail(error.message);
        setStatus("error");
        return;
      }
      applyUser(data.session?.user ?? null);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        passwordRecoveryUserId = session?.user.id ?? null;
      } else if (!session || event === "USER_UPDATED" || session.user.id !== passwordRecoveryUserId) {
        passwordRecoveryUserId = null;
      }
      applyUser(session?.user ?? null);
    });
    return () => {
      active = false;
      generation++;
      for (const timer of timers) window.clearTimeout(timer);
      listener.subscription.unsubscribe();
    };
  }, [applyDemoPersona]);

  const signIn = useCallback(async (loginId: string, password: string) => {
    clearInstructorView();
    if (questPreviewOnly) {
      const name = normalizeLoginId(loginId).replace(/\s/g, "");
      if (name !== "강예지" && name !== "수강생k") throw new Error("auth/invalid-credential");
      loginId = name;
    }
    const credentials = await internalCredentials(loginId, password);
    const db = getSupabase();
    const { error } = await db.auth.signInWithPassword({
      email: credentials.email,
      password: credentials.password,
    });
    if (!error) return;
    // Preserve existing K-MOVE / instructor authentication. Only on invalid
    // credentials, try the instructor-registered tutoring account, including
    // its first-login PIN. Successful sessions check required setup above.
    if (questPreviewOnly || error.code !== "invalid_credentials") throw error;
    const { data, error: tutoringError } = await db.functions.invoke("kmove-tutoring-login", {
      body: { name: credentials.normalizedId, pin: password },
    });
    if (tutoringError) {
      const status = tutoringError.context?.status;
      if (status === 429) throw new Error("auth/too-many-requests");
      if (status === 401) throw new Error("auth/invalid-credential");
      throw new Error("auth/network-request-failed");
    }
    if (typeof data?.access_token !== "string" || typeof data?.refresh_token !== "string") {
      throw new Error("auth/invalid-credential");
    }
    const { error: sessionError } = await db.auth.setSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
    });
    if (sessionError) throw sessionError;
  }, []);

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    if (!user?.email) throw new Error("auth/not-signed-in");
    if (!/^\d{4}$/.test(currentPassword) || !/^\d{4}$/.test(newPassword)) {
      throw new Error("auth/invalid-pin");
    }
    if (newPassword === currentPassword) throw new Error("auth/password-unchanged");
    if (isTemporaryStudentPin(newPassword)) throw new Error("auth/reserved-temporary-pin");
    const db = getSupabase();
    const { error: verifyError } = await db.auth.signInWithPassword({
      email: user.email,
      password: `Kmove:${currentPassword}`,
    });
    if (verifyError) {
      if (verifyError.code === "invalid_credentials") throw new Error("auth/current-password-incorrect");
      throw verifyError;
    }
    const { error } = await db.auth.updateUser({ password: `Kmove:${newPassword}` });
    if (error) throw error;
  }, [user]);

  const signOut = useCallback(async () => {
    if (isPreviewDemoAllowed() && demoPersona) {
      applyDemoPersona(null);
      window.location.replace("/login");
      return;
    }
    await signOutSupabase();
    clearInstructorView();
    setUser(null);
    setNeedsPinSetup(false);
    setIsPasswordRecovery(false);
    setErrorDetail(null);
    setStatus("signedOut");
    // Full navigation also discards account-specific in-memory queries and
    // prevents a stale asynchronous role lookup from restoring the old UI.
    window.location.replace("/login");
  }, [demoPersona, applyDemoPersona]);

  const enterPreviewDemo = useCallback(
    (persona: PreviewDemoPersona) => {
      if (!isPreviewDemoAllowed()) return;
      applyDemoPersona(persona);
    },
    [applyDemoPersona],
  );

  return (
    <Ctx.Provider
      value={{
        status,
        canUseQuest: !needsPinSetup && canEnterQuestDevelopment(user?.id, status, questMemberId)
          && (status !== "instructor" || user?.id === viewOwner),
        canUseDailyFeed: !!user && user.id === feedMemberId,
        canChooseView: status === "instructor" && !!user && user.id === viewOwner,
        isStudentPreview: false,
        studentPreviewTrack: null,
        isPreviewDemo: isPreviewDemoAllowed() && demoPersona !== null,
        previewDemoPersona: isPreviewDemoAllowed() ? demoPersona : null,
        user,
        errorDetail,
        needsPinSetup,
        isPasswordRecovery,
        hasCourseEnrollment: !!user && user.id === courseStudentId,
        hasClassroomAccount: !!user && user.id === classroomAccountId,
        signIn,
        signOut,
        changePassword,
        enterPreviewDemo,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const value = useContext(Ctx);
  if (!value) throw new Error("useAuth outside AuthProvider");
  return value;
}

export function StudentPreviewProvider({ track, children }: { track: StudentPreviewTrack; children: ReactNode }) {
  const auth = useAuth();
  if (!auth.canChooseView) return null;
  return (
    <Ctx.Provider value={{
      ...auth,
      status: "student",
      isStudentPreview: true,
      studentPreviewTrack: track,
      canUseQuest: auth.canUseQuest && track === "K",
      canUseDailyFeed: true,
      hasCourseEnrollment: track !== "C",
      hasClassroomAccount: track === "C",
    }}>
      {children}
    </Ctx.Provider>
  );
}
