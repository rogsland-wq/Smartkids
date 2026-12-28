import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const RULES_PATH = path.resolve(process.cwd(), 'firestore.rules');
const BLUEPRINT_PATH = path.resolve(process.cwd(), 'firebase-blueprint.json');

interface DirtyDozenCase {
  id: number;
  name: string;
  target: string;
  requiredRuleGuard: RegExp;
  rationale: string;
}

const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Self-Assigned Admin Role Escalation',
    target: '/users/{userId} create',
    requiredRuleGuard: /hasValidInviteCode\(/,
    rationale: 'Teacher/Admin role assignment must verify an active invitationCodes document or bootstrapped admin.',
  },
  {
    id: 2,
    name: 'Shadow Field Injection on User Create',
    target: '/users/{userId} create',
    requiredRuleGuard: /data\.keys\(\)\.hasOnly\(\[/,
    rationale: 'Strict keys().hasOnly() blocks ghost fields like isSuperAdmin.',
  },
  {
    id: 3,
    name: 'Role Privilege Escalation on Update',
    target: '/users/{userId} update',
    requiredRuleGuard: /incoming\(\)\.role\s*==\s*existing\(\)\.role/,
    rationale: 'Role field must remain immutable during non-admin self-updates.',
  },
  {
    id: 4,
    name: 'Cross-User PII Read',
    target: '/users/{userId} get',
    requiredRuleGuard: /allow get:\s*if\s*isSignedIn\(\)\s*&&\s*isValidId\(userId\)\s*&&\s*\(isOwner\(userId\)\s*\|\|\s*isAdmin\(\)\)/,
    rationale: 'Users collection PII can only be read by owner or admin.',
  },
  {
    id: 5,
    name: 'Unverified Email Spoofing',
    target: 'Global verified user gate',
    requiredRuleGuard: /request\.auth\.token\.email_verified\s*==\s*true/,
    rationale: 'Bootstrapped admin and standard writes must verify email_verified == true.',
  },
  {
    id: 6,
    name: 'Student Listing All Link Codes',
    target: '/studentLinkCodes/{linkCode} list',
    requiredRuleGuard: /allow list:\s*if\s*false;/,
    rationale: 'Collection list scraping on studentLinkCodes must be denied.',
  },
  {
    id: 7,
    name: 'Forged Parent Link Without Valid Link Code',
    target: '/parentLinks/{linkId} create',
    requiredRuleGuard: /exists\(\/databases\/\$\(database\)\/documents\/studentLinkCodes\//,
    rationale: 'Parent links must verify the referenced studentLinkCode document exists and matches studentId.',
  },
  {
    id: 8,
    name: 'Parent Reading Unlinked Student Progress',
    target: '/studentProgress/{studentId} get/list',
    requiredRuleGuard: /isParentOf\(studentId\)/,
    rationale: 'Parents may only read progress for students explicitly linked to them.',
  },
  {
    id: 9,
    name: 'Teacher Creating Mission for Unassigned Class',
    target: '/classMissions/{missionId} create',
    requiredRuleGuard: /incoming\(\)\.classCode\s+in\s+getUserAssignedClasses\(\)/,
    rationale: 'Teachers may only create missions for classes in their assignedClasses.',
  },
  {
    id: 10,
    name: 'Client-Spoofed Timestamp',
    target: 'Global create/update timestamps',
    requiredRuleGuard: /incoming\(\)\.createdAt\s*==\s*request\.time/,
    rationale: 'Server timestamp equality prevents client-spoofed timestamps.',
  },
  {
    id: 11,
    name: 'ID Poisoning / Resource Exhaustion',
    target: 'Document ID path variables',
    requiredRuleGuard: /function isValidId\(id\)\s*\{[^}]*id\.size\(\)\s*<=\s*128/,
    rationale: 'isValidId constrains ID length and regex characters on all single-doc rules.',
  },
  {
    id: 12,
    name: 'Value Poisoning on Allowed Update Key',
    target: '/users/{userId} update',
    requiredRuleGuard: /allow update:\s*if\s*isVerifiedUser\(\)\s*&&\s*isValidId\(userId\)\s*&&\s*isValidUser\(incoming\(\)\)/,
    rationale: 'Validation helper isValidUser() wraps the entire update rule before affectedKeys checks.',
  },
  {
    id: 13,
    name: 'Cross-User Preferences Tampering',
    target: '/userPreferences/{userId} get/update',
    requiredRuleGuard: /match \/userPreferences\/\{userId\}[\s\S]*?allow list:\s*if\s*false;[\s\S]*?isValidUserPreferences\(incoming\(\)\)/,
    rationale: 'User preferences must forbid collection listing and enforce owner-only validated writes.',
  },
  {
    id: 14,
    name: 'Orphaned or Spoofed Activity Injection',
    target: '/studentProgress/{studentId}/activities/{activityId} create',
    requiredRuleGuard: /match \/studentProgress\/\{studentId\}\/activities\/\{activityId\}[\s\S]*?isValidStudentActivity\(incoming\(\)\)[\s\S]*?exists\(\/databases\/\$\(database\)\/documents\/studentProgress\/\$\(studentId\)\)/,
    rationale: 'Subcollection activities must validate schema and check parent studentProgress existence via Master Gate.',
  },
  {
    id: 15,
    name: 'Student Reading Unpublished Draft or Wrong-Grade Material',
    target: '/learningMaterials/{materialId} get/list',
    requiredRuleGuard: /match \/learningMaterials\/\{materialId\}[\s\S]*?existing\(\)\.published == true &&[\s\S]*?existing\(\)\.grade == getUserGrade\(\)[\s\S]*?'PUB_G' \+ string\(getUserGrade\(\)\) \+ '_ALL'/,
    rationale: 'Students may only read published learning materials matching their own grade and allowed class scope.',
  },
  {
    id: 16,
    name: 'Student Creating, Editing, or Deleting Learning Material',
    target: '/learningMaterials/{materialId} create/update/delete',
    requiredRuleGuard: /match \/learningMaterials\/\{materialId\}[\s\S]*?allow create:[\s\S]*?isAdmin\(\) \|\|\s*\(isTeacherAllowedGrade\(incoming\(\)\.grade\)[\s\S]*?allow delete:[\s\S]*?isAdmin\(\) \|\|\s*isTeacherAllowedGrade\(existing\(\)\.grade\)/,
    rationale: 'Only Admin or Teachers scoped to their assigned class grades can write or delete learning materials.',
  },
  {
    id: 17,
    name: 'Teacher Cross-Grade Write or Unsafe Video URL Injection',
    target: '/learningMaterials/{materialId} validation',
    requiredRuleGuard: /function isValidVideoUrl\(url\)[\s\S]*?\^https:\/\/[\s\S]*?function isValidAccessKeys\(data\)[\s\S]*?data\.published == false && data\.accessKeys == \['DRAFT_G'/,
    rationale: 'videoUrl must be empty or HTTPS-only and accessKeys must strictly match published state and grade.',
  },
  {
    id: 18,
    name: 'Student Creating or Editing Question Bank',
    target: '/assessmentQuestions/{questionId} create/update/delete',
    requiredRuleGuard: /match \/assessmentQuestions\/\{questionId\}[\s\S]*?allow create:[\s\S]*?isValidAssessmentQuestion\(incoming\(\)\)[\s\S]*?isAdmin\(\) \|\|\s*\(isTeacherAllowedGrade\(incoming\(\)\.grade\)/,
    rationale: 'Only Admin or grade-assigned Teachers may create, edit, or delete assessment questions.',
  },
  {
    id: 19,
    name: 'Student Modifying Exam & Evaluation Timer/Result Policy',
    target: '/assessmentPolicies/{policyId} create/update',
    requiredRuleGuard: /match \/assessmentPolicies\/\{policyId\}[\s\S]*?allow create:[\s\S]*?isValidAssessmentPolicy\(incoming\(\)\)[\s\S]*?isAdmin\(\) \|\|\s*isTeacherAllowedGrade\(incoming\(\)\.grade\)[\s\S]*?'evalTimerEnabled', 'evalTimerMinutes'/,
    rationale: 'Students cannot alter Evaluasi/Ujian timer settings, resume permission, or teacher result visibility policy.',
  },
  {
    id: 20,
    name: 'Student Re-Opening Submitted Exam Session (Terminal State Lock)',
    target: '/assessmentSessions/{sessionId} update',
    requiredRuleGuard: /match \/assessmentSessions\/\{sessionId\}[\s\S]*?allow update:[\s\S]*?existing\(\)\.status == 'in_progress'/,
    rationale: 'Once an assessment session reaches submitted status, non-admins cannot reopen or mutate it.',
  },
  {
    id: 21,
    name: 'Cross-Student Session or Submission Snooping/Tampering',
    target: '/assessmentSubmissions/{submissionId} read/update',
    requiredRuleGuard: /match \/assessmentSubmissions\/\{submissionId\}[\s\S]*?isParentOf\(existing\(\)\.studentId\)[\s\S]*?allow update:\s*if\s*isAdmin\(\)/,
    rationale: 'Submissions are scoped to owner, linked parent, assigned teacher, or admin and immutable to students after submission.',
  },
  {
    id: 22,
    name: 'Duplicate Assessment Result Injection',
    target: '/assessment_results/{resultId} create',
    requiredRuleGuard: /match \/assessment_results\/\{resultId\}[\s\S]*?!exists\(\/databases\/\$\(database\)\/documents\/assessment_results\/\$\(resultId\)\)[\s\S]*?incoming\(\)\.resultId == resultId &&[\s\S]*?incoming\(\)\.sessionId == resultId/,
    rationale: 'Each exam sessionId can produce at most one assessment_results document keyed deterministically by sessionId.',
  },
  {
    id: 23,
    name: 'Student Tampering Saved Academic Score Across Devices',
    target: '/assessment_results/{resultId} update/delete',
    requiredRuleGuard: /match \/assessment_results\/\{resultId\}[\s\S]*?allow update:[\s\S]*?incoming\(\)\.objectiveEarnedWeight == existing\(\)\.objectiveEarnedWeight[\s\S]*?incoming\(\)\.answers == existing\(\)\.answers[\s\S]*?getUserRole\(\) == 'teacher' &&[\s\S]*?allow delete:\s*if\s*isAdmin\(\)/,
    rationale: 'Students cannot modify or delete saved assessment_results on any device; only assigned teachers/admins can update essay rubric grading fields.',
  },
  {
    id: 24,
    name: 'Student Modifying Diagnosis Mastery Thresholds',
    target: '/diagnosis_thresholds/{configId} create/update/delete',
    requiredRuleGuard: /match \/diagnosis_thresholds\/\{configId\}[\s\S]*?isValidDiagnosisThreshold\(incoming\(\)\)[\s\S]*?getUserRole\(\) == 'teacher'[\s\S]*?allow delete:\s*if\s*isAdmin\(\)/,
    rationale: 'Only verified teachers/admins may configure mastery thresholds; students cannot lower passing criteria.',
  },
  {
    id: 25,
    name: 'Invalid Threshold Range or Single-Question Diagnosis Config',
    target: 'isValidDiagnosisThreshold helper',
    requiredRuleGuard: /data\.developingMin < data\.masteredMin[\s\S]*?data\.minQuestionsRequired >= 2/,
    rationale: 'Rules enforce developingMin < masteredMin and minQuestionsRequired >= 2 to prevent single-question diagnosis bias.',
  },
  {
    id: 26,
    name: 'Cross-Student Learning Diagnosis Snooping or Listing',
    target: '/learning_diagnoses/{studentId} get/list',
    requiredRuleGuard: /match \/learning_diagnoses\/\{studentId\}[\s\S]*?isParentOf\(studentId\)[\s\S]*?resource\.data\.studentId == request\.auth\.uid/,
    rationale: 'Students may only read their own diagnosis, parents only linked children, and teachers only assigned classes.',
  },
  {
    id: 27,
    name: 'Unbounded Diagnosis Document Injection',
    target: 'isValidLearningDiagnosis helper',
    requiredRuleGuard: /data\.submaterialDiagnoses\.size\(\) <= 30[\s\S]*?data\.errorPatterns\.size\(\) <= 5[\s\S]*?data\.trendPoints\.size\(\) <= 20/,
    rationale: 'Diagnosis arrays are strictly bounded to prevent oversized Firestore documents and quota bloat.',
  },
  {
    id: 28,
    name: 'Student or Parent Accessing or Writing Uploaded Question Files',
    target: '/uploaded_files/{fileId} read/create',
    requiredRuleGuard: /match \/uploaded_files\/\{fileId\}[\s\S]*?allow list:[\s\S]*?getUserRole\(\) == 'teacher' && resource\.data\.ownerUid == request\.auth\.uid[\s\S]*?allow create:[\s\S]*?isValidUploadedFile\(incoming\(\)\)[\s\S]*?incoming\(\)\.ownerUid == request\.auth\.uid/,
    rationale: 'Only verified Admins or Teacher owners can read or write /uploaded_files metadata.',
  },
  {
    id: 29,
    name: 'Unsafe Extension or Non-HTTPS Download URL in Uploaded Files',
    target: 'isValidUploadedFile helper',
    requiredRuleGuard: /data\.extension in \['pdf', 'docx', 'xlsx', 'pptx', 'jpg', 'png'\][\s\S]*?data\.downloadUrl\.matches\('\^https:\/\/\[\^\\\\s\]\+\$'\)/,
    rationale: 'Uploaded file records only allow the 6 supported document/image formats and strict HTTPS or cloud-file URLs.',
  },
  {
    id: 30,
    name: 'Orphaned or Cross-Owner Binary File Chunk Access',
    target: '/uploaded_files/{fileId}/chunks/{chunkId}',
    requiredRuleGuard: /match \/uploaded_files\/\{fileId\}\/chunks\/\{chunkId\}[\s\S]*?exists\(\/databases\/\$\(database\)\/documents\/uploaded_files\/\$\(fileId\)\)[\s\S]*?allow update: if false;/,
    rationale: 'Binary file chunks require an existing parent /uploaded_files doc owned by the verified teacher/admin and are immutable.',
  },
  {
    id: 31,
    name: 'Student Uploading or Listing Question Media',
    target: '/question_media/{mediaId}',
    requiredRuleGuard: /match \/question_media\/\{mediaId\}[\s\S]*?allow list: if false;[\s\S]*?isValidQuestionMedia\(incoming\(\)\)[\s\S]*?\(isAdmin\(\) \|\| getUserRole\(\) == 'teacher'\)/,
    rationale: 'Only verified teachers/admins may create immutable compressed question media; bulk listing is disabled.',
  },
  {
    id: 32,
    name: 'Cross-User Access or Role Tampering on Pending Registrations',
    target: '/pendingRegistrations/{userId}',
    requiredRuleGuard: /match \/pendingRegistrations\/\{userId\}[\s\S]*?allow get: if isSignedIn\(\) && isValidId\(userId\) && isOwner\(userId\);[\s\S]*?allow list: if false;[\s\S]*?isValidPendingRegistration\(incoming\(\)\)[\s\S]*?incoming\(\)\.role == existing\(\)\.role/,
    rationale: 'Pending registration intent must be strictly owner-only with bulk list denied and role immutable on update.',
  },
  {
    id: 33,
    name: 'Parent Listing Unlinked Child Assessment Results',
    target: '/assessment_results/{resultId} list',
    requiredRuleGuard: /match \/assessment_results\/\{resultId\}[\s\S]*?allow list:[\s\S]*?getUserRole\(\) == 'parent' && isParentOf\(resource\.data\.studentId\)/,
    rationale: 'Parents can list assessment results strictly for students verified in /parentLinks.',
  },
  {
    id: 34,
    name: 'Student or Unassigned Teacher Writing Exam Schedules',
    target: '/examSchedules/{scheduleId} create/update/delete',
    requiredRuleGuard: /match \/examSchedules\/\{scheduleId\}[\s\S]*?isValidExamSchedule\(incoming\(\)\)[\s\S]*?getUserRole\(\) == 'teacher' && incoming\(\)\.classCode in getUserAssignedClasses\(\)/,
    rationale: 'Exam schedules may only be created, updated, or deleted by Admins or Teachers for their assigned classes.',
  },
];

test('firestore.rules enforces default-deny catch-all and covers all blueprint collections', () => {
  const rules = fs.readFileSync(RULES_PATH, 'utf8');
  const blueprint = JSON.parse(fs.readFileSync(BLUEPRINT_PATH, 'utf8')) as {
    firestore: Record<string, unknown>;
  };

  assert.match(rules, /rules_version\s*=\s*'2';/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);

  for (const collectionPath of Object.keys(blueprint.firestore)) {
    assert.ok(
      rules.includes(`match ${collectionPath}`),
      `Missing match block in firestore.rules for blueprint path: ${collectionPath}`
    );
  }
});

for (const tc of DIRTY_DOZEN_CASES) {
  test(`Dirty Dozen #${tc.id} (${tc.name}) is blocked by firestore.rules`, () => {
    const rules = fs.readFileSync(RULES_PATH, 'utf8');
    assert.match(rules, tc.requiredRuleGuard, `${tc.target}: ${tc.rationale}`);
  });
}
