import type { CareProfile, LeadIntake, LeadMovementScreeningResult } from "@/lib/types";

export interface TrackSuggestion {
  phase: "1" | "2" | "3";
  careProfileName: string;
  careProfileId: string | null;
  reasons: string[];
}

// Turns one movement screening + the intake questionnaire into a starting
// track/phase suggestion the coach reviews and confirms -- never applied
// automatically. The phase call is driven purely by the screening (the
// mechanical, well-defined signal); the track call leans on intake flags
// that already distinguish the 6 population-based care profiles from each
// other, checked most-clinically-specific first. Phase 4 (Speed) is
// deliberately never suggested -- nobody starts a 16-week cycle there.
export function suggestStartingPoint(
  intake: LeadIntake | null,
  results: LeadMovementScreeningResult[],
  careProfiles: CareProfile[]
): TrackSuggestion {
  const reasons: string[] = [];

  const anyPain = results.some((r) => r.pain);
  const regressCount = results.filter((r) => r.plan === "regress").length;
  const lowScoreCount = results.filter((r) => r.score != null && r.score <= 1).length;
  const maintainCount = results.filter((r) => r.plan === "maintain").length;
  const midScoreCount = results.filter((r) => r.score === 2).length;

  let phase: "1" | "2" | "3";
  if (anyPain || regressCount > 0 || lowScoreCount > 0) {
    phase = "1";
    if (anyPain) reasons.push("Pain flagged during the screening");
    if (regressCount > 0) {
      reasons.push(
        `${regressCount} movement${regressCount === 1 ? "" : "s"} marked "regress"`
      );
    }
  } else if (maintainCount > 0 || midScoreCount > 0) {
    phase = "2";
    reasons.push("Movements held up but aren't yet full quality across the board");
  } else {
    phase = "3";
    reasons.push("Every screened movement came back clean with no pain");
  }

  let careProfileName = "General Population";
  if (intake?.pregnancy_postpartum) {
    careProfileName = "Postpartum/Pelvic-Health";
    reasons.push("Pregnancy/postpartum noted on intake");
  } else if (
    intake?.pots_dysautonomia ||
    intake?.mcas ||
    intake?.autoimmune_condition ||
    intake?.heart_condition
  ) {
    careProfileName = "Chronic Illness Support";
    reasons.push("Chronic condition noted on intake (POTS, MCAS, autoimmune, or heart)");
  } else if (intake?.osteoporosis || intake?.joint_replacement) {
    careProfileName = "Medically Conservative";
    reasons.push("Bone density or joint-replacement history noted on intake");
  } else if (intake?.fall_past_year || intake?.near_fall || intake?.fear_of_falling) {
    careProfileName = "Senior/Fall-Prevention";
    reasons.push("Fall history or fear of falling noted on intake");
  } else if (anyPain || intake?.pain_location) {
    careProfileName = "Rehab-Forward";
    reasons.push(
      intake?.pain_location
        ? `Pain reported on intake: ${intake.pain_location}`
        : "Pain flagged during the screening"
    );
  } else {
    reasons.push("No flagged conditions or pain — standard progression applies");
  }

  const match = careProfiles.find((cp) => cp.name === careProfileName);
  return {
    phase,
    careProfileName,
    careProfileId: match?.id ?? null,
    reasons,
  };
}
