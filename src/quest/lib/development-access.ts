// The allowlist is bound to the user ID verified during the current auth request.
export const questPreviewOnly = import.meta.env["VITE_QUEST_PREVIEW_ONLY"] === "true";

export function canEnterQuestDevelopment(
  userId: string | undefined,
  status: string,
  verifiedTestId: string | null,
) {
  return !!userId && (status === "instructor" || (status === "student" && userId === verifiedTestId));
}
