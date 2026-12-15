import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "./auth";
import { listPreviewCohort, loadClassroomContext, type ClassroomContext } from "./classrooms";
import {
  getActivePreviewDemoPersona,
  getDemoClassroomContext,
  isPreviewDemoActive,
} from "./preview-demo";

interface State {
  loading: boolean;
  error: string | null;
  context: ClassroomContext | null;
  reload: () => Promise<void>;
}
const Context = createContext<State>({
  loading: false,
  error: null,
  context: null,
  reload: async () => {},
});
export function ClassroomProvider({ children }: { children: ReactNode }) {
  const { user, status, studentPreviewTrack, needsPinSetup } = useAuth();
  const userId = user?.id;
  const [context, setContext] = useState<ClassroomContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  const mounted = useRef(true);
  const reload = useCallback(async () => {
    const request = ++generation.current;
    if (!userId || !["student", "instructor"].includes(status)) return;
    try {
      if (isPreviewDemoActive()) {
        const persona = getActivePreviewDemoPersona()!;
        const next = getDemoClassroomContext(persona, studentPreviewTrack);
        if (!mounted.current || request !== generation.current) return;
        setContext(next);
        setError(null);
        return;
      }
      const cohort = studentPreviewTrack === "C";
      const next: ClassroomContext = studentPreviewTrack
        ? {
            role: "student",
            managed: cohort,
            enabled: true,
            is_test: cohort,
            classes: cohort ? await listPreviewCohort() : [],
          }
        : await loadClassroomContext();
      if (!mounted.current || request !== generation.current) return;
      setContext(next);
      setError(null);
    } catch (reason) {
      if (mounted.current && request === generation.current) {
        setContext(null);
        setError(reason instanceof Error ? reason.message : "수업 소속을 불러오지 못했습니다.");
      }
    } finally {
      if (mounted.current && request === generation.current) setLoading(false);
    }
  }, [userId, status, studentPreviewTrack]);
  const invalidateRequests = useCallback(() => {
    generation.current++;
  }, []);
  useEffect(() => {
    mounted.current = true;
    setContext(null);
    setLoading(true);
    void reload();
    const refresh = () => {
      if (document.visibilityState !== "hidden") void reload();
    };
    window.addEventListener("focus", refresh);
    return () => {
      mounted.current = false;
      invalidateRequests();
      window.removeEventListener("focus", refresh);
    };
  }, [reload, needsPinSetup, invalidateRequests]);
  return (
    <Context.Provider value={{ context, loading, error, reload }}>{children}</Context.Provider>
  );
}
export function useClassroom() {
  return useContext(Context);
}
