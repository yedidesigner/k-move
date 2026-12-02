import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { getTutoringRole } from "@/lib/tutoring-availability";
import { AuthRedirect } from "./AuthRedirect";
import { Spinner } from "./lms";

/** Resolve the calendar destination for a signed-in student after PIN verification. */
export function TutoringLanding({ userId, children }: { userId: string; children: ReactNode }) {
  const role = useQuery({
    queryKey: ["tutoring-landing", userId],
    queryFn: getTutoringRole,
    retry: false,
    staleTime: 5_000,
  });
  if (role.isPending) return <Spinner label="내 수업을 확인하는 중" />;
  if (role.isSuccess && role.data === "student") return <AuthRedirect to="/tutoring" />;
  // The existing LMS also works before the availability migration is applied.
  return <>{children}</>;
}

export function TutoringShortcut({ userId }: { userId: string }) {
  const role = useQuery({
    queryKey: ["tutoring-landing", userId],
    queryFn: getTutoringRole,
    retry: false,
  });
  return role.data === "student" && !role.isError ? (
    <Link className="underline" to="/tutoring">
      TUTORING 예약 캘린더
    </Link>
  ) : null;
}
