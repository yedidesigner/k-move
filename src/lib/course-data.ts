import { getSupabase } from "./supabase";

// Classroom login selects a data set. Database policies independently enforce
// the authenticated identity, classroom membership and initial PIN state.
let testData = false;
export function setTestCourseSession(enabled: boolean) {
  testData = enabled;
}

const tables = new Set([
  "kmove_enrollments", "kmove_student_drive_folders", "kmove_feedback_students",
  "kmove_feedback_images", "kmove_feedback_pins", "kmove_feedback_attachments",
  "kmove_feedback_attachment_comments", "kmove_feedback_reads", "kmove_assignments",
  "kmove_assignment_targets", "kmove_submission_drafts", "kmove_submissions",
  "kmove_submission_assets", "kmove_review_publications", "kmove_practice_messages",
  "kmove_practice_polls", "kmove_photo_posts", "kmove_photo_likes", "kmove_photo_comments",
]);
const rpcs = new Set([
  "kmove_save_submission_draft", "kmove_submit_assignment", "kmove_mark_feedback_read",
  "kmove_practice_cast_vote_with_reason", "kmove_practice_change_vote_with_reason",
  "kmove_practice_has_voted", "kmove_practice_my_vote", "kmove_practice_my_vote_reason",
  "kmove_practice_poll_complete", "kmove_practice_self_candidate_index",
  "kmove_practice_published_winners", "kmove_practice_winner_letters",
]);
const buckets = new Set([
  "kmove-feedback-files", "kmove-feedback-screenshots", "kmove-practice-files", "kmove-daily-photos",
]);

export function courseTable(name: string, sandbox = testData) {
  return sandbox && tables.has(name) ? name.replace("kmove_", "kmove_test_") : name;
}

export function getCourseData(testFeedback = false) {
  const db = getSupabase();
  // Reviewing a test upload must not switch the instructor's other queries.
  const sandbox = testData || testFeedback;
  return {
    from: (name: string) => db.from(courseTable(name, sandbox)),
    rpc(name: string, args?: Record<string, unknown>) {
      const rpcName = sandbox && rpcs.has(name) ? name.replace("kmove_", "kmove_test_") : name;
      return args === undefined ? db.rpc(rpcName) : db.rpc(rpcName, args);
    },
    storage: {
      from: (name: string) => db.storage.from(
        sandbox && buckets.has(name) ? name.replace("kmove-", "kmove-test-") : name,
      ),
    },
  };
}
