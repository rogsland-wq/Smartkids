export type AppPage =
  | 'splash'
  | 'login'
  | 'register'
  | 'student-dashboard'
  | 'learning-world'
  | 'subject'
  | 'learning-material'
  | 'edu-games'
  | 'quiz'
  | 'student-progress'
  | 'study-schedule'
  | 'parent-dashboard'
  | 'teacher-dashboard'
  | 'admin-dashboard'
  | 'material-management'
  | 'question-bank'
  | 'profile'
  | 'settings';

export type UserRole = 'student' | 'parent' | 'teacher' | 'admin';

export type RoleCode = 'STUDENT' | 'PARENT' | 'TEACHER' | 'ADMIN';

export type SubjectTheme = 'blue' | 'green' | 'purple' | 'yellow' | 'sky' | 'indigo';

export type SubjectIconName =
  | 'calculator'
  | 'book-open'
  | 'globe'
  | 'flask'
  | 'shield'
  | 'heart-handshake'
  | 'palette'
  | 'sparkles';

export type AvatarId = 'explorer' | 'scholar' | 'robot';

export interface AvatarOption {
  id: AvatarId;
  name: string;
  tagline: string;
  imageUrl: string;
  accentBg: string;
}

export interface MaterialSlide {
  id: string;
  title: string;
  summary: string;
  keyPoints: string[];
  funFact: string;
  interactiveCheck?: {
    prompt: string;
    options: string[];
    correctIndex: number;
    feedbackCorrect: string;
    feedbackRetry: string;
  };
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  xpReward: number;
}

export interface SubjectChapter {
  id: string;
  number: number;
  title: string;
  description: string;
  durationMinutes: number;
  status: 'completed' | 'active' | 'locked';
  starsEarned: number;
  maxStars: number;
  slides: MaterialSlide[];
  quizQuestions: QuizQuestion[];
}

export interface SubjectData {
  id: string;
  name: string;
  islandName: string;
  shortDesc: string;
  icon?: SubjectIconName;
  illustrationKey?: string;
  theme: SubjectTheme;
  level: number;
  xp: number;
  academicScore: number;
  masteryPercent: number;
  starsEarned: number;
  totalStars: number;
  gradeRange: number[];
  mapPosition: { xPercent: number; yPercent: number };
  chapters: SubjectChapter[];
}

export interface LearningMaterialInput {
  subjectId: string;
  grade: number;
  chapterNumber: number;
  chapterTitle: string;
  subchapterOrder: number;
  subchapterTitle: string;
  title: string;
  explanation: string;
  illustrationKey: string;
  exampleQuestion: string;
  exampleSteps: string[];
  exampleAnswer: string;
  videoUrl: string;
  summaryPoints: string[];
  practicePrompt: string;
  practiceOptions: string[];
  practiceCorrectIndex: number;
  practiceFeedbackCorrect: string;
  practiceFeedbackRetry: string;
  published: boolean;
  allowedClassCodes: string[];
}

export interface LearningMaterialRecord extends LearningMaterialInput {
  materialId: string;
  accessKeys: string[];
  authorId: string;
  authorName: string;
  source?: 'catalog' | 'cloud';
  updatedAtMs?: number;
}

export interface GroupedChapterMaterials {
  chapterNumber: number;
  chapterTitle: string;
  subchapters: LearningMaterialRecord[];
}

export interface LearningMission {
  id: string;
  title: string;
  description: string;
  subjectId: string;
  type: 'Harian' | 'Mingguan';
  progress: number;
  target: number;
  xpReward: number;
  starReward: number;
  claimed: boolean;
}

export interface RecentActivity {
  id: string;
  title: string;
  subjectId: string;
  subjectName: string;
  activityType: 'Kuis' | 'Materi' | 'Misi' | 'Game';
  scoreLabel: string;
  timeAgo: string;
  starsEarned: number;
  chapterId?: string;
}

export interface StudentBadge {
  id: string;
  name: string;
  description: string;
  unlocked: boolean;
  theme: SubjectTheme;
  earnedDate?: string;
}

export interface WeeklyStudyDay {
  day: string;
  minutes: number;
  xp: number;
}

export interface StudentProfileData {
  id: string;
  name: string;
  nickname: string;
  username: string;
  birthDate: string;
  linkCode: string;
  grade: number;
  className: string;
  schoolName: string;
  avatarId: AvatarId;
  totalXp: number;
  totalStars: number;
  streakDays: number;
  motto: string;
  badges: StudentBadge[];
  weeklyStudy: WeeklyStudyDay[];
}

export interface ParentChildSummary {
  id: string;
  name: string;
  linkCode: string;
  grade: number;
  classCode?: string;
  className: string;
  schoolName?: string;
  avatarId: AvatarId;
  academicAverage: number;
  masteryPercent: number;
  weeklyMinutes: number;
  dailyLimitMinutes: number;
  streakDays: number;
  totalXp?: number;
  totalStars?: number;
  hasRecordedScores?: boolean;
  strongSubject: string;
  focusSubject: string;
  parentTip: string;
  weeklyStudy?: WeeklyStudyDay[];
  subjectScores: {
    subjectId?: string;
    name: string;
    score: number;
    mastery: number;
    theme: SubjectTheme;
    completedChapters?: number;
    totalChapters?: number;
    hasData?: boolean;
  }[];
  recentNotes: { title: string; detail: string; time: string }[];
  updatedAtMs?: number;
}

export interface TeacherStudentItem {
  id: string;
  name: string;
  classCode: string;
  grade?: number;
  linkCode?: string;
  avatarId: AvatarId;
  averageScore: number;
  masteryPercent: number;
  completedMissions: number;
  streakDays?: number;
  totalXp?: number;
  totalStars?: number;
  weeklyMinutes?: number;
  status: 'Unggul' | 'Stabil' | 'Perlu Bimbingan';
  focusTopic: string;
  lastActivitySummary?: string;
  subjectScores?: Record<string, { score: number; mastery: number }>;
  updatedAtMs?: number;
}

export interface ClassAnnouncement {
  id: string;
  title: string;
  classCode: string;
  subjectName: string;
  dueLabel: string;
  completedCount: number;
  totalStudents: number;
}

export type ExamScheduleStatus = 'terjadwal' | 'berlangsung' | 'selesai';

export interface ExamScheduleInput {
  classCode: string;
  grade: number;
  subjectId: string;
  subjectName: string;
  chapterTitle: string;
  title: string;
  mode: 'kuis' | 'evaluasi' | 'ujian';
  examDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  durationMinutes: number;
  status: ExamScheduleStatus;
  notes: string;
}

export interface ExamScheduleRecord extends ExamScheduleInput {
  scheduleId: string;
  teacherId: string;
  teacherName: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export type DashboardTimePeriod = 'all' | '7d' | '30d' | '90d';

export interface TeacherDashboardFilters {
  classCode: string; // 'all' or e.g. '4A'
  studentId: string; // 'all' or student uid
  subjectId: string; // 'all' or subjectId
  chapterTitle: string; // 'all' or chapter title
  period: DashboardTimePeriod;
}

export interface AdminGradeCurriculum {
  grade: number;
  activeStudents: number;
  subjectsCount: number;
  modulesCount: number;
  avgMastery: number;
  published: boolean;
}

export interface InvitationCodeInfo {
  code: string;
  role: 'teacher' | 'admin';
  label: string;
  assignedClasses: string[];
  schoolName: string;
}

export interface UserPreferences {
  soundEnabled: boolean;
  reducedMotion: boolean;
  largeText: boolean;
  dailyReminder: boolean;
  parentWeeklyDigest: boolean;
}

export interface UserAccountInfo {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  username?: string;
  birthDate?: string;
  grade?: number;
  classCode?: string;
  linkCode?: string;
  linkedStudentIds?: string[];
  assignedClasses?: string[];
  school: string;
  avatarId: AvatarId;
  motto: string;
}

export interface StudentRegisterInput {
  fullName: string;
  username: string;
  email: string;
  password: string;
  birthDate: string;
  grade: number;
  avatarId: AvatarId;
}

export interface ParentRegisterInput {
  fullName: string;
  email: string;
  password: string;
  whatsappNumber?: string;
  relation?: 'Ayah' | 'Ibu' | 'Wali';
  childrenCount?: number;
  childLinkCode?: string;
}

export interface TeacherRegisterInput {
  fullName: string;
  email: string;
  password: string;
  schoolInviteCode: string;
}

// =========================================================================
// TAHAP 6: INTERACTIVE QUIZ & EXAM SYSTEM TYPES
// =========================================================================

export type AssessmentQuestionType =
  | 'multiple-choice'
  | 'complex-multiple-choice'
  | 'true-false'
  | 'short-answer'
  | 'matching'
  | 'essay'
  | 'image-based'
  | 'story-problem';

export type AssessmentDifficulty = 'mudah' | 'sedang' | 'sulit';

export type AssessmentMode = 'latihan' | 'kuis' | 'evaluasi' | 'ujian';

export type ExamResultPolicy = 'score-and-review' | 'score-only' | 'teacher-release';

export interface MatchingPair {
  left: string;
  right: string;
}

export interface EssayRubricItem {
  id: string;
  criterion: string;
  maxPoints: number;
  description: string;
}

export interface EssayRubricGradeEntry {
  rubricScores: Record<string, number>;
  awardedPoints: number;
  maxPoints: number;
  comment: string;
}

export type AssessmentReviewStatus = 'auto_graded' | 'pending_review' | 'graded';

export interface SubchapterScoreItem {
  chapterTitle: string;
  subchapterTitle: string;
  totalQuestions: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  pendingEssayCount: number;
  earnedWeight: number;
  totalWeight: number;
  score: number;
}

export interface AssessmentAnswerKey {
  correctIndex?: number;
  correctIndices?: number[];
  correctBoolean?: boolean;
  acceptedAnswers?: string[];
  matchingMap?: Record<string, string>;
  essayKeywords?: string[];
  sampleEssayAnswer?: string;
}

export interface AssessmentQuestionInput {
  subjectId: string;
  grade: number;
  chapterTitle: string;
  subchapterTitle: string;
  type: AssessmentQuestionType;
  difficulty: AssessmentDifficulty;
  weight: number;
  question: string;
  storyContext: string;
  imageKey: string;
  options: string[];
  matchingLeft: string[];
  matchingRight: string[];
  answerKey: AssessmentAnswerKey;
  essayRubric?: EssayRubricItem[];
  explanation: string;
  published: boolean;
  imageSource?: 'document_extraction' | 'manual_upload' | 'none';
  imageMatchStatus?: 'verified' | 'needs_review' | 'manual';
  imageConfidence?: number;
  imageMatchReason?: string;
}

export interface AssessmentQuestionRecord extends AssessmentQuestionInput {
  questionId: string;
  accessKeys: string[];
  authorId: string;
  authorName: string;
  source?: 'catalog' | 'cloud';
  updatedAtMs?: number;
}

export interface StudentAnswerValue {
  selectedIndex?: number;
  selectedIndices?: number[];
  booleanValue?: boolean;
  textValue?: string;
  matchingPairs?: Record<string, string>;
  essayText?: string;
}

export interface ExamPolicyConfig {
  policyId: string;
  subjectId: string;
  grade: number;
  timerEnabled: boolean;
  timerMinutes: number;
  evalTimerEnabled: boolean;
  evalTimerMinutes: number;
  allowResumeOnDisconnect: boolean;
  resultPolicy: ExamResultPolicy;
  passingScore: number;
  updatedBy?: string;
  updatedAtMs?: number;
}

export interface AssessmentSessionRecord {
  sessionId: string;
  studentId: string;
  classCode: string;
  subjectId: string;
  grade: number;
  mode: AssessmentMode;
  currentIndex: number;
  answers: Record<string, StudentAnswerValue>;
  remainingSeconds: number;
  allowResume: boolean;
  status: 'in_progress' | 'submitted';
  startedAtMs: number;
  updatedAtMs: number;
}

export interface QuestionEvaluationResult {
  questionId: string;
  type: AssessmentQuestionType;
  chapterTitle?: string;
  subchapterTitle?: string;
  answered: boolean;
  isCorrect: boolean;
  earnedWeight: number;
  maxWeight: number;
  needsManualReview: boolean;
  essayStatus?: 'auto' | 'pending_review' | 'graded';
  feedbackLabel: string;
}

export interface AssessmentEvaluationSummary {
  totalQuestions: number;
  answeredCount: number;
  unansweredCount: number;
  correctCount: number;
  incorrectCount: number;
  pendingEssayCount: number;
  earnedWeight: number;
  totalWeight: number;
  objectiveEarnedWeight: number;
  objectiveTotalWeight: number;
  objectiveScore: number;
  accuracyPercent: number;
  score: number;
  starsEarned: number;
  xpEarned: number;
  predicate: 'Sangat Baik' | 'Baik' | 'Cukup' | 'Perlu Latihan';
  needsManualReview: boolean;
  reviewStatus: AssessmentReviewStatus;
  subchapterScores: SubchapterScoreItem[];
  results: QuestionEvaluationResult[];
}

export interface AssessmentSubmissionRecord {
  submissionId: string;
  studentId: string;
  studentName: string;
  classCode: string;
  subjectId: string;
  subjectName: string;
  grade: number;
  chapterTitle: string;
  mode: AssessmentMode;
  resultPolicy: ExamResultPolicy;
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  earnedWeight: number;
  totalWeight: number;
  score: number;
  xpEarned: number;
  starsEarned: number;
  durationSeconds: number;
  answers: Record<string, StudentAnswerValue>;
  needsManualReview: boolean;
  submittedAtMs: number;
}

export interface AssessmentResultRecord {
  resultId: string;
  sessionId: string;
  studentId: string;
  studentName: string;
  classCode: string;
  subjectId: string;
  subjectName: string;
  grade: number;
  chapterTitle: string;
  subchapterTitles: string[];
  mode: AssessmentMode;
  resultPolicy: ExamResultPolicy;
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  pendingEssayCount: number;
  earnedWeight: number;
  totalWeight: number;
  objectiveEarnedWeight: number;
  objectiveTotalWeight: number;
  objectiveScore: number;
  finalScore: number;
  accuracyPercent: number;
  predicate: AssessmentEvaluationSummary['predicate'];
  durationSeconds: number;
  subchapterScores: SubchapterScoreItem[];
  answers: Record<string, StudentAnswerValue>;
  essayGrades?: Record<string, EssayRubricGradeEntry>;
  reviewStatus: AssessmentReviewStatus;
  reviewedBy?: string;
  reviewedAtMs?: number;
  teacherFeedback?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

// =========================================================================
// TAHAP 9: AI LEARNING DIAGNOSIS TYPES
// =========================================================================

export type MasteryCategory =
  | 'mastered'
  | 'needs_improvement'
  | 'not_mastered'
  | 'insufficient_data';

export type ErrorPatternType =
  | 'concept_error'
  | 'calculation_error'
  | 'reading_error'
  | 'careless_error'
  | 'instruction_error';

export type DiagnosisEvidenceLevel = 'data_backed' | 'suspected';

export interface DiagnosisThresholdValues {
  masteredMin: number;
  developingMin: number;
  minQuestionsRequired: number;
  minAttemptsRequired: number;
}

export interface DiagnosisThresholdConfig extends DiagnosisThresholdValues {
  configId: string;
  subjectId: string; // 'default' or specific subjectId
  grade: number; // 0 = all grades, 1..6 = specific SD grade
  updatedBy: string;
  updatedAtMs: number;
}

export interface ErrorPatternInsight {
  type: ErrorPatternType;
  label: string;
  count: number;
  percentage: number;
  evidenceLevel: DiagnosisEvidenceLevel;
  summary: string;
  affectedSubchapters: string[];
}

export interface SubmaterialDiagnosisItem {
  chapterTitle: string;
  subchapterTitle: string;
  subjectId: string;
  subjectName: string;
  score: number;
  attemptsCount: number;
  totalQuestions: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  category: MasteryCategory;
  isSufficientData: boolean;
  trend: 'up' | 'stable' | 'down' | 'new';
  recommendedDifficulty: AssessmentDifficulty;
  recommendedQuestionCount: number;
}

export interface SubjectDiagnosisSummary {
  subjectId: string;
  subjectName: string;
  score: number;
  category: MasteryCategory;
  isSufficientData: boolean;
  totalQuestions: number;
  attemptsCount: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
}

export interface DiagnosisRecommendation {
  id: string;
  priority: 'high' | 'medium' | 'low';
  subjectId: string;
  subjectName: string;
  reviewMaterialTitle: string;
  practiceFocus: string;
  difficulty: AssessmentDifficulty;
  questionCount: number;
  nextTarget: string;
  rationale: string;
  evidenceLevel: DiagnosisEvidenceLevel;
}

export interface AbilityTrendPoint {
  id: string;
  label: string;
  fullDate: string;
  score: number;
  subjectName: string;
  modeTitle: string;
  category: MasteryCategory;
}

export interface LearningDiagnosisRecord {
  studentId: string;
  studentName: string;
  classCode: string;
  grade: number;
  overallScore: number;
  overallCategory: MasteryCategory;
  thresholds: DiagnosisThresholdValues;
  totalAssessmentsAnalyzed: number;
  totalQuestionsAnalyzed: number;
  sufficientData: boolean;
  narrativeSummary: string;
  subjectSummaries: SubjectDiagnosisSummary[];
  submaterialDiagnoses: SubmaterialDiagnosisItem[];
  errorPatterns: ErrorPatternInsight[];
  recommendations: DiagnosisRecommendation[];
  trendPoints: AbilityTrendPoint[];
  dataBackedFindings: string[];
  suspectedHypotheses: string[];
  lastAssessmentId: string;
  updatedAtMs: number;
}

export type SupportedUploadFormat =
  | 'pdf'
  | 'docx'
  | 'doc'
  | 'xlsx'
  | 'pptx'
  | 'jpg'
  | 'png'
  | 'webp';

export interface UploadedFileRecord {
  fileId: string;
  originalName: string;
  extension: SupportedUploadFormat;
  mimeType: string;
  sizeBytes: number;
  storagePath: string;
  downloadUrl: string;
  subjectId: string;
  grade: number;
  chapterTitle: string;
  extractedCount: number;
  publishedCount: number;
  ownerUid: string;
  ownerName: string;
  createdAtMs: number;
}

export interface ExtractedEmbeddedImage {
  id: string;
  tokenId?: string;
  label: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  file: File;
  previewUrl: string;
  uploadedUrl?: string;
  matchedQuestionNumbers?: number[];
  pageNumber?: number;
  contentHash?: string;
  sourceKind?: 'embedded' | 'page_crop' | 'document_photo';
}

export interface QuestionImportDraft extends AssessmentQuestionInput {
  draftId: string;
  hasAnswerKey: boolean;
  needsKeyReview: boolean;
  selectedForPublish: boolean;
  sourceFileId?: string;
  sourceFileName?: string;
  publishedQuestionId?: string;
  duplicateOfId?: string;
  duplicateReason?: string;
  extractionNote?: string;
  matchedImageToken?: string;
  matchedImageTokens?: string[];
  autoAttachedImage?: boolean;
  needsImageReview?: boolean;
  sourcePageNumber?: number;
}

export interface UploadProgressState {
  phase:
    | 'idle'
    | 'validating'
    | 'uploading_storage'
    | 'extracting'
    | 'detecting_images'
    | 'matching_ai'
    | 'validating_ai'
    | 'ready'
    | 'publishing'
    | 'done'
    | 'error';
  percent: number;
  label: string;
  detail?: string;
}

// =========================================================================
// GAME EDUKASI & JADWAL BELAJAR TYPES
// =========================================================================

export type EduGameId = 'hitung-cepat' | 'memori-ilmu' | 'fakta-kilat';

export interface EduGameResult {
  gameId: EduGameId;
  gameTitle: string;
  subjectId: string;
  subjectName: string;
  grade: number;
  score: number;
  accuracyPercent: number;
  correctCount: number;
  totalRounds: number;
  bestCombo: number;
  starsEarned: number;
  xpEarned: number;
  durationSeconds: number;
}

export type StudyDayOfWeek =
  | 'senin'
  | 'selasa'
  | 'rabu'
  | 'kamis'
  | 'jumat'
  | 'sabtu'
  | 'minggu';

export type StudyScheduleActivityType = 'materi' | 'game' | 'latihan' | 'evaluasi';

export interface StudyScheduleInput {
  studentId: string;
  studentName: string;
  dayOfWeek: StudyDayOfWeek;
  startTime: string; // HH:mm
  durationMinutes: number;
  subjectId: string;
  subjectName: string;
  activityType: StudyScheduleActivityType;
  topicTitle: string;
  notes: string;
}

export interface StudyScheduleItem extends StudyScheduleInput {
  scheduleId: string;
  parentId: string;
  completedDates: string[]; // YYYY-MM-DD
  createdAtMs: number;
  updatedAtMs: number;
}


