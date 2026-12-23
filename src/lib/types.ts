export type Role = "coach" | "client" | "lead";

export interface Profile {
  id: string;
  role: Role;
  created_at: string;
}

export type PaymentSchedule = "pay_as_you_go" | "monthly";

export interface Client {
  id: string;
  name: string;
  track: string | null;
  phase: string | null;
  sessions_allotted: number | null;
  notes: string | null;
  created_at: string;
  user_id: string | null;
  care_profile_id: string | null;
  days_per_week: number | null;
  session_mode: "in_person" | "virtual" | null;
  video_sessions_enabled: boolean;
  last_inactivity_nudge_sent_at: string | null;
  preferred_name: string | null;
  date_of_birth: string | null;
  phone: string | null;
  email: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  physician_name: string | null;
  physician_phone: string | null;
  start_date: string | null;
  payment_schedule: PaymentSchedule | null;
  primary_goal: string | null;
  secondary_goal: string | null;
  key_health_notes: string | null;
  profile_completed_at: string | null;
  last_document_nudge_sent_at: string | null;
  last_service_checkin_nudge_sent_at: string | null;
  archived_at: string | null;
  symptom_tracker_enabled: boolean;
  last_viewed_at: string | null;
  timezone: string;
  language: "en" | "es";
  hold_started_at: string | null;
  hold_retainer_waived: boolean;
  program_last_updated_at: string | null;
  late_cancel_free_remaining: number | null;
  pro_bono: boolean;
  pro_bono_rate: number | null;
  calorie_goal_enabled: boolean;
  daily_calorie_goal: number | null;
  is_test: boolean;
  partner_client_id: string | null;
  session_rate: number | null;
  self_led: boolean;
  self_led_last_checkin: string | null;
  monthly_checkin: boolean;
  digest_reviewed_at: string | null;
  theme: string;
  notify_announcements: boolean;
  notify_streaks: boolean;
  notify_tracking_reminders: boolean;
  last_celebrated_streak_length: number;
  flex_scheduling: boolean;
  weekly_inperson_goal: number | null;
  weekly_solo_goal: number | null;
  nutrition_goal: number | null;
}

export type AnnouncementCategory = "announcement" | "emergency";

export interface CoachAnnouncement {
  id: string;
  title: string;
  body: string;
  category: AnnouncementCategory;
  recipient_count: number;
  created_at: string;
}

export interface SessionEntry {
  exercise: string;
  sets: string;
  reps: string;
  weight: string;
  // Present only on entries logged from the client's own program page --
  // ties the free-text entry back to the actual prescribed movement (and
  // whichever swap was active, if any) instead of just a typed name.
  exercise_id?: string;
  substitute_exercise_id?: string | null;
  // Only set (and only differs from `exercise`) when substitute_exercise_id
  // is set -- the name of the movement actually prescribed at log time.
  prescribed_exercise?: string;
  notes?: string;
  // Storage object path in the private "form-checks" bucket, e.g.
  // "{client_id}/{uuid}-{filename}" -- not a URL. Generate a short-lived
  // signed URL when actually displaying it.
  media_path?: string | null;
}

export interface CoachWorkoutTemplate {
  id: string;
  name: string;
  entries: SessionEntry[];
  source_session_id: string | null;
  created_at: string;
  updated_at: string;
}

export type SessionType =
  | "program"
  | "freestyle"
  | "conversation"
  | "recovery"
  | "assessment"
  | "nutritionist";

export interface BodyMapMarker {
  regionId: number;
  level: number;
  label: string;
}

export interface NutritionSessionDetails {
  eating_patterns: string | null;
  goals: string | null;
  recommendations: string | null;
  challenges: string | null;
  follow_ups: string | null;
}

export interface TrainingSession {
  id: string;
  client_id: string;
  day_label: string;
  date: string;
  entries: SessionEntry[];
  rating: number | null;
  day_notes: string | null;
  logged_by: "coach" | "client";
  session_type: SessionType;
  body_map: BodyMapMarker[] | null;
  payment_status: "paid" | "unpaid" | "waived" | null;
  payment_id: string | null;
  nutrition_details: NutritionSessionDetails | null;
  coached: boolean;
  coach_notes: string | null;
  // Only ever set on a freestyle session -- naming it is what makes it
  // show up as a repeatable workout on the client's My Workouts page.
  workout_name: string | null;
  created_at: string;
}

export interface ClientNote {
  id: string;
  client_id: string;
  note: string;
  priority: boolean;
  created_at: string;
}

export interface BusinessSettings {
  id: true;
  cash_app_cashtag: string | null;
  zelle_info: string | null;
  cash_note: string | null;
  google_meet_link: string | null;
  session_address: string | null;
  session_location_notes: string | null;
  last_digest_email_sent_on: string | null;
  last_morning_digest_sent_on: string | null;
  weather_zip: string | null;
  updated_at: string;
}

export interface BusinessFinanceSettings {
  id: true;
  estimated_tax_rate: number | null;
  updated_at: string;
}

export interface BusinessExpense {
  id: string;
  date: string;
  category: string;
  description: string;
  amount: number;
  created_at: string;
}

export interface BusinessCredential {
  id: string;
  label: string;
  renewal_date: string;
  notes: string | null;
  created_at: string;
}

export interface ClientMilestone {
  id: string;
  client_id: string;
  title: string;
  notes: string | null;
  target_date: string | null;
  achieved_at: string | null;
  achieved_note: string | null;
  created_at: string;
}

export interface Checkin {
  id: string;
  client_id: string;
  date: string;
  sleep: string | null;
  water: string | null;
  food: string | null;
  energy: string | null;
  mood: string | null;
  notes: string | null;
  logged_by: "coach" | "client";
  created_at: string;
}

export interface Activity {
  id: string;
  client_id: string;
  date: string;
  type: string;
  duration: string | null;
  notes: string | null;
  logged_by: "coach" | "client";
  coach_notes: string | null;
  photo_path: string | null;
  // Optional exercise/sets/reps rows -- same shape as a session's entries,
  // populated when the activity (most often a class) was structured
  // enough to describe that way. Lets it be promoted into a program day;
  // most activities leave this empty.
  entries: SessionEntry[];
  created_at: string;
}

export type RequestStatus = "pending" | "confirmed" | "declined" | "countered";

export type RequestType = "session" | "checkin_call" | "video_session" | "class_interest";

export type ReplyItemType = "activity" | "nutrition";

export interface CoachItemReply {
  id: string;
  item_type: ReplyItemType;
  item_id: string;
  client_id: string;
  emoji: string | null;
  note: string | null;
  created_at: string;
  updated_at: string;
}

export interface SessionRequest {
  id: string;
  client_id: string;
  preferred_date: string;
  preferred_time: string | null;
  note: string | null;
  status: RequestStatus;
  reschedule_from_date: string | null;
  request_type: RequestType;
  countered_date: string | null;
  countered_time: string | null;
  duration_minutes: number;
  created_at: string;
  event_id: string | null;
}

export type CoachEventKind = "class" | "workshop";

export interface CoachEvent {
  id: string;
  kind: CoachEventKind;
  title: string;
  description: string | null;
  event_date: string;
  start_time: string;
  end_time: string;
  pdf_path: string | null;
  visible_to_clients: boolean;
  blocked_date_id: string | null;
  created_at: string;
}

export type Phase = "1" | "2" | "3" | "4";

export interface CareProfile {
  id: string;
  name: string;
  description: string | null;
  client_label: string | null;
  created_at: string;
}

export interface CareProfilePacket {
  id: string;
  care_profile_id: string;
  phase: Phase;
  storage_path: string;
  created_at: string;
}

export type MuscleGroup =
  | "Glutes"
  | "Hamstrings"
  | "Quads"
  | "Calves"
  | "Adductors"
  | "Abductors"
  | "Back"
  | "Chest"
  | "Shoulders"
  | "Biceps"
  | "Triceps"
  | "Core"
  | "Full Body"
  | "Balance/Mobility";

export type MovementType = "compound" | "accessory" | "mobility";
export type Laterality = "bilateral" | "per_arm" | "per_leg" | "per_side";

export type MovementPattern =
  | "squat"
  | "hinge"
  | "lunge"
  | "push"
  | "pull"
  | "rotation"
  | "gait"
  | "carry"
  | "core"
  | "mobility"
  | "other";
export type PlaneOfMotion = "sagittal" | "frontal" | "transverse" | "multi_planar";

export interface Exercise {
  id: string;
  name: string;
  client_description: string | null;
  coach_cues: string | null;
  regress_to_id: string | null;
  progress_to_id: string | null;
  primary_muscle_group: MuscleGroup | null;
  movement_type: MovementType | null;
  laterality: Laterality | null;
  movement_pattern: MovementPattern | null;
  plane_of_motion: PlaneOfMotion | null;
  video_url: string | null;
  created_at: string;
}

export interface ProgramDay {
  id: string;
  care_profile_id: string;
  phase: Phase;
  day_number: 1 | 2 | 3;
  day_label: string;
  created_at: string;
}

export interface ProgramDayExercise {
  id: string;
  program_day_id: string;
  exercise_id: string;
  position: number;
  superset_group: string | null;
  sets: string | null;
  reps: string | null;
  tempo: string | null;
  created_at: string;
}

export interface ClientPhaseHistory {
  id: string;
  client_id: string;
  cycle_number: number;
  phase: Phase;
  started_on: string;
  planned_weeks: number;
  ended_on: string | null;
  created_at: string;
}

export interface ClientProgramOverride {
  id: string;
  client_id: string;
  program_day_exercise_id: string;
  substitute_exercise_id: string | null;
  sets_override: string | null;
  reps_override: string | null;
  tempo_override: string | null;
  removed: boolean;
  position_override: number | null;
  edited_by: "coach" | "client";
  active: boolean;
  created_at: string;
}

export interface CareProfilePhaseNotes {
  id: string;
  care_profile_id: string;
  phase: Phase;
  headline: string | null;
  coach_tips: string | null;
  extra_care: string | null;
  cardio_guidance: string | null;
  created_at: string;
}

export interface ServiceCheckin {
  id: string;
  client_id: string;
  date: string;
  satisfaction: number | null;
  what_working: string | null;
  what_would_help: string | null;
  anything_else: string | null;
  testimonial_consent: boolean;
  created_at: string;
}

export type ProgressPhotoAngle = "front" | "side" | "back" | "other";

export interface ClientProgressPhoto {
  id: string;
  client_id: string;
  date: string;
  angle: ProgressPhotoAngle | null;
  photo_path: string;
  notes: string | null;
  created_at: string;
}

export interface ClientFlagOverride {
  id: string;
  client_id: string;
  flag_key: "inactive" | "high_risk" | "session_not_logged" | "self_led_no_checkin";
  reason: string;
  until_date: string | null;
  created_at: string;
}

export type HabitCategory =
  | "movement"
  | "nutrition"
  | "recovery"
  | "mindset"
  | "sleep"
  | "other";
export type HabitTrackingType = "check" | "quantity";
export type HabitFrequency = "daily" | "weekdays" | "specific_days" | "weekly_count";
// 'evening' habits (a nighttime routine) are due the night of, but aren't
// logged until after -- the dashboard shifts its due-date back one day so
// a client checking in the next morning is prompted about last night,
// not a night that hasn't happened yet.
export type HabitTimeOfDay = "anytime" | "evening";

export interface ClientHabit {
  id: string;
  client_id: string;
  name: string;
  active: boolean;
  created_at: string;
  category: HabitCategory;
  tracking_type: HabitTrackingType;
  target_value: number | null;
  target_unit: string | null;
  frequency: HabitFrequency;
  frequency_days: number[] | null;
  frequency_count: number | null;
  instructions: string | null;
  created_by: "coach" | "client";
  time_of_day: HabitTimeOfDay;
}

export interface ClientHabitLog {
  id: string;
  habit_id: string;
  client_id: string;
  log_date: string;
  level: number | null;
  value: number | null;
  note: string | null;
  created_at: string;
}

export interface ClientSymptom {
  id: string;
  client_id: string;
  name: string;
  active: boolean;
  created_at: string;
}

export interface ClientSymptomDayLog {
  id: string;
  symptom_id: string;
  client_id: string;
  log_date: string;
  level: number | null;
  note: string | null;
  shared_with_coach: boolean;
  created_at: string;
}

export interface ClientNutritionLog {
  id: string;
  client_id: string;
  log_date: string;
  meal_label: string | null;
  description: string | null;
  hunger_before: number | null;
  fullness_after: number | null;
  satisfaction: number | null;
  calories: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  notes: string | null;
  photo_path: string | null;
  recipe_id: string | null;
  servings_logged: number | null;
  food_item_id: string | null;
  food_quantity: number | null;
  food_quantity_unit: "g" | "serving" | null;
  meal_suggestion_id: string | null;
  created_at: string;
}

export interface MealSuggestion {
  id: string;
  client_id: string;
  title: string;
  meal_type: "breakfast" | "lunch" | "dinner" | "snack" | null;
  details: string | null;
  note: string | null;
  calories: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  dismissed_at: string | null;
  created_at: string;
}

export interface FoodItem {
  id: string;
  source: "openfoodfacts" | "usda" | "custom";
  external_id: string | null;
  barcode: string | null;
  name: string;
  brand: string | null;
  default_serving_label: string | null;
  default_serving_grams: number | null;
  calories_per_100g: number | null;
  protein_g_per_100g: number | null;
  carbs_g_per_100g: number | null;
  fat_g_per_100g: number | null;
  calories_per_serving: number | null;
  protein_g_per_serving: number | null;
  carbs_g_per_serving: number | null;
  fat_g_per_serving: number | null;
  is_shared: boolean;
  created_by_client_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface ClientRecipe {
  id: string;
  client_id: string;
  name: string;
  servings: number;
  calories: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  ingredients: string | null;
  instructions: string | null;
  notes: string | null;
  active: boolean;
  created_at: string;
}

export type ScheduleCadence = "weekly" | "biweekly" | "monthly";

export interface ClientSchedule {
  id: string;
  client_id: string;
  day_of_week: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  time_of_day: string;
  duration_minutes: number;
  label: string | null;
  active: boolean;
  cadence: ScheduleCadence;
  anchor_date: string;
  created_at: string;
}

export type PaymentKind =
  | "session"
  | "late_cancellation_fee"
  | "retainer"
  | "barter";

export interface Payment {
  id: string;
  client_id: string;
  description: string;
  amount: number;
  due_date: string;
  paid_on: string | null;
  waived_on: string | null;
  reminder_sent_at: string | null;
  kind: PaymentKind;
  session_occurrence_id: string | null;
  request_id: string | null;
  created_at: string;
}

export interface CompSessionPackage {
  id: string;
  client_id: string;
  label: string;
  session_value: number;
  comp_sessions_total: number;
  comp_sessions_used: number;
  discount_rate: number | null;
  discount_sessions_total: number;
  discount_sessions_used: number;
  previous_session_rate: number | null;
  signed_on_recurring_at: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface PushSubscriptionRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth_key: string;
  user_agent: string | null;
  created_at: string;
}

export type OccurrenceStatus =
  | "scheduled"
  | "completed"
  | "rescheduled"
  | "cancelled"
  | "late_cancelled";

export interface SessionOccurrence {
  id: string;
  client_id: string;
  client_schedule_id: string | null;
  occurrence_date: string;
  status: OccurrenceStatus;
  rescheduled_to_date: string | null;
  notes: string | null;
  reminder_sent_at: string | null;
  cancelled_by: "coach" | "client" | null;
  is_video_session: boolean;
  duration_minutes: number;
  created_at: string;
}

export interface CoachAvailability {
  id: string;
  day_of_week: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  start_time: string;
  end_time: string;
  created_at: string;
}

export interface CoachBlockedDate {
  id: string;
  blocked_date: string;
  // Both null = the whole day is blocked. Both set = only that window
  // within the day is blocked.
  start_time: string | null;
  end_time: string | null;
  reason: string | null;
  created_at: string;
}

export type LegalDocumentKey =
  | "contract"
  | "onboarding_form"
  | "disclaimer"
  | "minor_consent"
  | "community_agreement"
  | "monthly_plan_terms"
  | "payg_plan_terms";

export interface LegalDocument {
  id: string;
  key: LegalDocumentKey;
  title: string;
  body: string;
  version: number;
  requires_signature: boolean;
  assigned_to_all: boolean;
  updated_at: string;
}

export interface ClientDocumentAssignment {
  id: string;
  client_id: string;
  document_id: string;
  assigned_at: string;
}

export interface ClientMinorConsent {
  id: string;
  client_id: string;
  minor_full_name: string | null;
  minor_date_of_birth: string | null;
  minor_age: number | null;
  minor_grade: string | null;
  minor_sports: string | null;
  guardian_full_name: string | null;
  guardian_phone: string | null;
  guardian_email: string | null;
  guardian_relationship: string | null;
  guardian_update_preference: "text" | "email" | "in_person" | null;
  emergency_contact_name: string | null;
  emergency_contact_relationship: string | null;
  emergency_contact_phone: string | null;
  physician_name: string | null;
  physician_phone: string | null;
  diagnosis_treatment: string | null;
  other_conditions_meds_allergies: string | null;
  athletic_training_clearance: string | null;
  guardian_signature_name: string | null;
  signed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ClientDocumentAcknowledgment {
  id: string;
  client_id: string;
  document_id: string;
  document_version: number;
  signed_name: string | null;
  acknowledged_at: string;
  signed_via: "app" | "external";
  external_file_path: string | null;
}

export interface Measurement {
  id: string;
  client_id: string;
  date: string;
  weight: number | null;
  neck: number | null;
  chest: number | null;
  waist: number | null;
  hips: number | null;
  thigh_l: number | null;
  thigh_r: number | null;
  bicep_l: number | null;
  bicep_r: number | null;
  notes: string | null;
  logged_by: "coach" | "client";
  created_at: string;
}

export type LeadStatus = "new" | "converted" | "archived";

export interface Lead {
  id: string;
  user_id: string | null;
  name: string;
  email: string;
  phone: string | null;
  note: string | null;
  status: LeadStatus;
  converted_client_id: string | null;
  created_at: string;
  preferred_name: string | null;
  date_of_birth: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  physician_name: string | null;
  physician_phone: string | null;
  profile_completed_at: string | null;
  previewing: boolean;
  preview_care_profile_id: string | null;
  preview_phase: Phase | null;
  ready_to_transition: boolean;
  ready_to_transition_at: string | null;
}

export type SlidingScaleStatus = "pending" | "approved" | "declined";

export interface SlidingScaleApplication {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  situation: string;
  what_would_work: string;
  status: SlidingScaleStatus;
  approved_rate: number | null;
  coach_notes: string | null;
  decided_at: string | null;
  created_at: string;
}

export interface LeadAssessmentRequest {
  id: string;
  lead_id: string;
  preferred_date: string;
  preferred_time: string | null;
  note: string | null;
  status: RequestStatus;
  created_at: string;
  confirmed_date: string | null;
  confirmed_time: string | null;
}

export interface LeadPacketRequest {
  id: string;
  lead_id: string;
  care_profile_id: string;
  status: "pending" | "paid_and_sent";
  paid_at: string | null;
  note: string | null;
  created_at: string;
}

export type MedicalClearance = "have_clearance" | "in_progress" | "not_needed";
export type NutritionRelationship =
  | "comfortable"
  | "complicated"
  | "actively_working"
  | "rather_not_say";
export type FitnessLevel =
  | "complete_beginner"
  | "some_experience"
  | "moderately_active"
  | "previously_very_active"
  | "athlete_competitive";
export type DietHistory =
  | "never"
  | "once_or_twice"
  | "many_times"
  | "currently_on_one";
export type CoachingStyle =
  | "lots_of_encouragement"
  | "push_me_challenge_me"
  | "quiet_and_focused"
  | "flexible_read_my_mood";
export type FeedbackStyle =
  | "direct_and_honest"
  | "mix_of_both"
  | "gentle_and_encouraging"
  | "mostly_positive_correct_big_issues";
export type ContactMethod = "text" | "email" | "call" | "reach_out_if_needed";
export type CheckinFrequency =
  | "weekly"
  | "every_session_only"
  | "only_if_i_reach_out"
  | "not_at_all_session_time_only";
export type AccountabilityStyle =
  | "regular_checkins_from_mickey"
  | "tracking_own_progress"
  | "scheduled_sessions_enough"
  | "friendly_reminders_nudges";
export type ReferralSource =
  | "friend_family"
  | "social_media"
  | "flyer"
  | "google"
  | "other";

export interface LeadIntake {
  id: string;
  lead_id: string;
  date_of_birth: string | null;
  why_here: string | null;
  why_worthwhile: string | null;
  fall_past_year: boolean;
  near_fall: boolean;
  fear_of_falling: boolean;
  balance_notes: string | null;
  osteoporosis: boolean;
  joint_replacement: boolean;
  arthritis: boolean;
  hypermobility: boolean;
  pots_dysautonomia: boolean;
  mcas: boolean;
  autoimmune_condition: boolean;
  bones_notes: string | null;
  medications: string | null;
  doctor_name: string | null;
  medical_clearance: MedicalClearance | null;
  lives_alone: boolean;
  drives_self: boolean;
  stairs_daily: boolean;
  day_to_day_notes: string | null;
  pain_location: string | null;
  pain_duration: string | null;
  pain_better: string | null;
  pain_worse: string | null;
  pain_type: string[] | null;
  energy_scale: number | null;
  sleep_scale: number | null;
  stress_scale: number | null;
  confidence_scale: number | null;
  nutrition_relationship: NutritionRelationship | null;
  nutrition_notes: string | null;
  food_allergies: string | null;
  support_system: string | null;
  competing_demands: string | null;
  fitness_level: FitnessLevel | null;
  body_satisfaction_scale: number | null;
  strong_areas: string | null;
  injuries_limitations: string | null;
  heart_condition: boolean;
  high_blood_pressure: boolean;
  diabetes: boolean;
  thyroid_condition: boolean;
  joint_issues: boolean;
  asthma: boolean;
  anxiety_depression: boolean;
  eating_disorder_history: boolean;
  pregnancy_postpartum: boolean;
  goal_change_description: string | null;
  goal_success_3_months: string | null;
  goal_held_back_before: string | null;
  goal_importance_scale: number | null;
  confidence_to_change_scale: number | null;
  foods_loved: string | null;
  foods_scary: string | null;
  diet_history: DietHistory | null;
  food_stress_scale: number | null;
  average_sleep_hours: string | null;
  sleep_duration_pattern: string | null;
  stress_sources: string | null;
  stress_coping: string | null;
  coaching_style: CoachingStyle | null;
  feedback_style: FeedbackStyle | null;
  contact_method: ContactMethod | null;
  checkin_frequency: CheckinFrequency | null;
  accountability_style: AccountabilityStyle | null;
  past_coach_what_didnt_work: string | null;
  anything_else: string | null;
  referral_source: ReferralSource | null;
  submitted_at: string | null;
  created_at: string;
}

export interface ClientIntake {
  id: string;
  client_id: string;
  date_of_birth: string | null;
  why_here: string | null;
  why_worthwhile: string | null;
  fall_past_year: boolean;
  near_fall: boolean;
  fear_of_falling: boolean;
  balance_notes: string | null;
  osteoporosis: boolean;
  joint_replacement: boolean;
  arthritis: boolean;
  hypermobility: boolean;
  pots_dysautonomia: boolean;
  mcas: boolean;
  autoimmune_condition: boolean;
  bones_notes: string | null;
  medications: string | null;
  doctor_name: string | null;
  medical_clearance: MedicalClearance | null;
  lives_alone: boolean;
  drives_self: boolean;
  stairs_daily: boolean;
  day_to_day_notes: string | null;
  pain_location: string | null;
  pain_duration: string | null;
  pain_better: string | null;
  pain_worse: string | null;
  pain_type: string[] | null;
  energy_scale: number | null;
  sleep_scale: number | null;
  stress_scale: number | null;
  confidence_scale: number | null;
  nutrition_relationship: NutritionRelationship | null;
  nutrition_notes: string | null;
  food_allergies: string | null;
  support_system: string | null;
  competing_demands: string | null;
  fitness_level: FitnessLevel | null;
  body_satisfaction_scale: number | null;
  strong_areas: string | null;
  injuries_limitations: string | null;
  heart_condition: boolean;
  high_blood_pressure: boolean;
  diabetes: boolean;
  thyroid_condition: boolean;
  joint_issues: boolean;
  asthma: boolean;
  anxiety_depression: boolean;
  eating_disorder_history: boolean;
  pregnancy_postpartum: boolean;
  goal_change_description: string | null;
  goal_success_3_months: string | null;
  goal_held_back_before: string | null;
  goal_importance_scale: number | null;
  confidence_to_change_scale: number | null;
  foods_loved: string | null;
  foods_scary: string | null;
  diet_history: DietHistory | null;
  food_stress_scale: number | null;
  average_sleep_hours: string | null;
  sleep_duration_pattern: string | null;
  stress_sources: string | null;
  stress_coping: string | null;
  coaching_style: CoachingStyle | null;
  feedback_style: FeedbackStyle | null;
  contact_method: ContactMethod | null;
  checkin_frequency: CheckinFrequency | null;
  accountability_style: AccountabilityStyle | null;
  past_coach_what_didnt_work: string | null;
  anything_else: string | null;
  referral_source: ReferralSource | null;
  submitted_at: string | null;
  created_at: string;
}


export type MovementName =
  | "squat"
  | "deadlift_hinge"
  | "lunge"
  | "push_up"
  | "plank"
  | "row";
export type MovementPlan = "regress" | "maintain" | "progress";

export interface LeadMovementScreening {
  id: string;
  lead_id: string;
  date: string;
  modifications_observations: string | null;
  coach_notes: string | null;
  created_at: string;
}

export type CommunityPostKind = "win" | "question" | "progress" | "general";

export interface CommunityPost {
  id: string;
  client_id: string;
  kind: CommunityPostKind;
  body: string | null;
  photo_path: string | null;
  created_at: string;
}

export interface CommunityPostComment {
  id: string;
  post_id: string;
  client_id: string | null;
  author_role: "client" | "coach";
  body: string;
  created_at: string;
}

export interface CommunityPostReaction {
  id: string;
  post_id: string;
  client_id: string;
  created_at: string;
}

export interface LeadMovementScreeningResult {
  id: string;
  screening_id: string;
  movement: MovementName;
  score: number | null;
  pain: boolean;
  plan: MovementPlan | null;
  notes: string | null;
}
