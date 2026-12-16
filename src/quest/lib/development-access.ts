// Temporary v2 gate. Only the instructor and isolated, DB-free demo can enter.
export function canEnterQuestDevelopment(
  userId: string | undefined,
  status: string,
  offlineDemoId: string | null,
) {
  return !!userId && (status === "instructor" || userId === offlineDemoId);
}
