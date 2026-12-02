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
import { loadClassroomContext, type ClassroomContext } from "./classrooms";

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
  const { user, status, isStudentPreview, needsPinSetup } = useAuth();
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
      const next = await loadClassroomContext();
      if (!mounted.current || request !== generation.current) return;
      setContext(isStudentPreview ? { ...next, managed: false, classes: [] } : next);
      setError(null);
    } catch (reason) {
      if (mounted.current && request === generation.current) {
        setContext(null);
        setError(reason instanceof Error ? reason.message : "수업 소속을 불러오지 못했습니다.");
      }
    } finally {
      if (mounted.current && request === generation.current) setLoading(false);
    }
  }, [userId, status, isStudentPreview]);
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
