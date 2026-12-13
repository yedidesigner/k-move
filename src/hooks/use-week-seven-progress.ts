import {
  WEEK_SEVEN_CHECKLIST,
  WEEK_SEVEN_PREPARATION,
  WEEK_SEVEN_STEPS,
} from "@/data/week-seven-practice";

import { progressConfig, usePracticeProgress } from "./use-practice-progress";

export const sevenProgress = progressConfig({
  id: "s07",
  // Keep the original anchors and leave the previous English workbook checks untouched.
  storageId: "s07-stitch",
  preparation: WEEK_SEVEN_PREPARATION,
  steps: WEEK_SEVEN_STEPS,
  checklist: WEEK_SEVEN_CHECKLIST,
});
export function useWeekSevenProgress(userId: string | null) {
  return usePracticeProgress(userId, sevenProgress);
}
