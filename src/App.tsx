import { useEffect, useMemo, useState } from 'react';
import {
  ASSESSMENT_MODE_META,
  mergeAssessmentQuestions,
} from './core/assessmentEngine';
import { DEFAULT_CURRICULUM_MATERIALS } from './core/curriculumCatalog';
import { computeLearningDiagnosis } from './core/diagnosisEngine';
import { buildVerifiedParentChildIds } from './core/firestoreListenerGuard';
import { getDefaultHomeForRole } from './core/learningEngine';
import {
  filterMaterialsForUser,
  mergeCloudAndCatalogMaterials,
} from './core/materialEngine';
import { bumpTodayWeeklyStudy } from './core/progressSync';
import { QUESTION_BANK_CATALOG } from './core/questionBankCatalog';
import {
  partitionQuestionsForDeleteAll,
  readPersistedDeletedQuestionIds,
  writePersistedDeletedQuestionIds,
} from './core/questionBankBatch';
import {
  canAccessPage,
  filterChildrenForParent,
  normalizeActiveRole,
  resolveActiveParentChildId,
} from './core/rbac';
import { soundFx } from './core/soundFx';
import {
  createFreshStudentBadges,
  createFreshStudentMissions,
  createFreshStudentSubjects,
  createFreshWeeklyStudy,
  deriveStudentBadges,
  getQuickChallengeTarget,
} from './core/studentDashboardEngine';
import {
  sortStudySchedules,
  toggleScheduleCompletedDate,
} from './core/studyScheduleEngine';
import {
  DEMO_PARENT_CHILDREN,
  INITIAL_MISSIONS,
  INITIAL_STUDENT_PROFILE,
  INITIAL_SUBJECTS,
} from './demo/demoData';
import { authService, firestoreDataService } from './services/authService';
import type {
  AppPage,
  AssessmentEvaluationSummary,
  AssessmentQuestionInput,
  AssessmentQuestionRecord,
  AssessmentResultRecord,
  AssessmentSessionRecord,
  AssessmentSubmissionRecord,
  AvatarId,
  ClassAnnouncement,
  DiagnosisThresholdConfig,
  EduGameResult,
  ExamPolicyConfig,
  LearningDiagnosisRecord,
  LearningMaterialRecord,
  LearningMission,
  ParentChildSummary,
  RecentActivity,
  StudentProfileData,
  StudyScheduleInput,
  StudyScheduleItem,
  SubjectData,
  UploadedFileRecord,
  UserAccountInfo,
  UserPreferences,
  UserRole,
} from './types/app';
import {
  EmailVerificationGate,
  type VerificationFeedback,
} from './components/auth/EmailVerificationGate';
import { ProtectedRouteGuard } from './components/auth/ProtectedRouteGuard';
import { AppShell } from './components/layout/AppShell';
import { EducationalGamesPage } from './pages/EducationalGamesPage';
import { LearningMaterialPage } from './pages/LearningMaterialPage';
import { LearningWorldPage } from './pages/LearningWorldPage';
import {
  LoginPage,
  type LoginPortal,
  type RegistrationTab,
} from './pages/LoginPage';
import { ParentDashboardPage } from './pages/ParentDashboardPage';
import { ProfilePage } from './pages/ProfilePage';
import { QuestionBankPage } from './pages/QuestionBankPage';
import { QuizPage } from './pages/QuizPage';
import { RegisterPage } from './pages/RegisterPage';
import { SettingsPage } from './pages/SettingsPage';
import { SplashPage } from './pages/SplashPage';
import { StudentDashboardPage } from './pages/StudentDashboardPage';
import { StudentProgressPage } from './pages/StudentProgressPage';
import { StudySchedulePage } from './pages/StudySchedulePage';
import { SubjectPage } from './pages/SubjectPage';

const PAGE_TITLES: Record<AppPage, string> = {
  splash: 'Smart Kids Academy',
  login: 'Masuk Akun',
  register: 'Daftar Akun',
  'student-dashboard': 'Beranda Anak',
  'learning-world': 'Materi Belajar',
  subject: 'Materi Mata Pelajaran',
  'learning-material': 'Materi Belajar',
  'edu-games': 'Game Edukasi',
  'study-schedule': 'Jadwal Belajar',
  'material-management': 'Materi Belajar',
  'question-bank': 'Upload & Kelola Soal',
  quiz: 'Latihan & Evaluasi',
  'student-progress': 'Analisis & Level',
  'parent-dashboard': 'Pantau Anak',
  'teacher-dashboard': 'Pantau Anak',
  'admin-dashboard': 'Pantau Anak',
  profile: 'Profil Pengguna',
  settings: 'Pengaturan',
};

function createFreshStudentProfile(): StudentProfileData {
  return {
    ...INITIAL_STUDENT_PROFILE,
    id: '',
    name: 'Siswa Smart Kids',
    nickname: 'Siswa',
    username: '',
    linkCode: '',
    totalXp: 0,
    totalStars: 0,
    streakDays: 0,
    badges: createFreshStudentBadges(INITIAL_STUDENT_PROFILE.badges),
    weeklyStudy: createFreshWeeklyStudy(),
  };
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<UserAccountInfo | null>(null);
  const [emailVerified, setEmailVerified] = useState(true);
  const [verificationFeedback, setVerificationFeedback] =
    useState<VerificationFeedback | null>(null);
  const [currentPage, setCurrentPage] = useState<AppPage>('splash');
  const [loginMode, setLoginMode] = useState<'login' | 'reset'>('login');
  const [loginPortal, setLoginPortal] = useState<LoginPortal>('student');
  const [registerInitialTab, setRegisterInitialTab] = useState<RegistrationTab>('student');

  const [student, setStudent] = useState<StudentProfileData>(() => createFreshStudentProfile());
  const [subjects, setSubjects] = useState<SubjectData[]>(() =>
    createFreshStudentSubjects(INITIAL_SUBJECTS)
  );
  const [missions, setMissions] = useState<LearningMission[]>(() =>
    createFreshStudentMissions(INITIAL_MISSIONS)
  );
  const [activities, setActivities] = useState<RecentActivity[]>([]);
  const [studentDataLoading, setStudentDataLoading] = useState(false);
  const [parentChildren, setParentChildren] = useState<ParentChildSummary[]>(DEMO_PARENT_CHILDREN);
  const [cloudParentChildren, setCloudParentChildren] = useState<ParentChildSummary[]>([]);
  const [verifiedCloudChildIds, setVerifiedCloudChildIds] = useState<string[]>([]);
  const [selectedParentChildId, setSelectedParentChildId] = useState<string>(() => {
    try {
      return localStorage.getItem('ska_selected_parent_child_v1') ?? '';
    } catch {
      return '';
    }
  });
  const [cloudClassMissions, setCloudClassMissions] = useState<ClassAnnouncement[]>([]);

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(INITIAL_SUBJECTS[0].id);
  const [selectedChapterId, setSelectedChapterId] = useState<string>(
    INITIAL_SUBJECTS[0].chapters[0].id
  );
  const [selectedMaterialId, setSelectedMaterialId] = useState<string | null>(null);
  const [selectedCurriculumGrade, setSelectedCurriculumGrade] = useState<number>(3);
  const [cloudMaterials, setCloudMaterials] = useState<LearningMaterialRecord[]>([]);
  const [localCompletedMaterialIds, setLocalCompletedMaterialIds] = useState<string[]>([]);

  // Bank Soal, Upload Soal, & Sistem Evaluasi
  const [cloudQuestions, setCloudQuestions] = useState<AssessmentQuestionRecord[]>([]);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFileRecord[]>([]);
  const [localQuestionOverrides, setLocalQuestionOverrides] = useState<
    Record<string, AssessmentQuestionRecord>
  >({});
  const [deletedQuestionIds, setDeletedQuestionIds] = useState<string[]>([]);
  const [examPolicies, setExamPolicies] = useState<Record<string, ExamPolicyConfig>>(() => {
    try {
      const raw = localStorage.getItem('ska_exam_policies_v1');
      return raw ? (JSON.parse(raw) as Record<string, ExamPolicyConfig>) : {};
    } catch {
      return {};
    }
  });
  const [assessmentSubmissions, setAssessmentSubmissions] = useState<AssessmentSubmissionRecord[]>(
    () => {
      try {
        const raw = localStorage.getItem('ska_assessment_submissions_v1');
        return raw ? (JSON.parse(raw) as AssessmentSubmissionRecord[]) : [];
      } catch {
        return [];
      }
    }
  );
  const [assessmentResults, setAssessmentResults] = useState<AssessmentResultRecord[]>(() => {
    try {
      const raw = localStorage.getItem('ska_assessment_results_v1');
      return raw ? (JSON.parse(raw) as AssessmentResultRecord[]) : [];
    } catch {
      return [];
    }
  });

  // Analisis Belajar & Jadwal Belajar
  const [diagnosisThresholds, setDiagnosisThresholds] = useState<DiagnosisThresholdConfig[]>(() => {
    try {
      const raw = localStorage.getItem('ska_diagnosis_thresholds_v1');
      return raw ? (JSON.parse(raw) as DiagnosisThresholdConfig[]) : [];
    } catch {
      return [];
    }
  });
  const [cloudStudentDiagnosis, setCloudStudentDiagnosis] =
    useState<LearningDiagnosisRecord | null>(null);
  const [cloudParentDiagnoses, setCloudParentDiagnoses] = useState<
    Record<string, LearningDiagnosisRecord>
  >({});
  const [cloudParentActivities, setCloudParentActivities] = useState<
    Record<string, RecentActivity[]>
  >({});
  const [isRefreshingDiagnosis, setIsRefreshingDiagnosis] = useState(false);

  const [studySchedules, setStudySchedules] = useState<StudyScheduleItem[]>(() => {
    try {
      const raw = localStorage.getItem('ska_study_schedules_v1');
      return raw ? sortStudySchedules(JSON.parse(raw) as StudyScheduleItem[]) : [];
    } catch {
      return [];
    }
  });

  const [preferences, setPreferences] = useState<UserPreferences>({
    soundEnabled: true,
    reducedMotion: false,
    largeText: false,
    dailyReminder: true,
    parentWeeklyDigest: true,
  });

  // Sinkronkan identitas akun siswa yang sedang login
  const syncStudentFromAccount = (account: UserAccountInfo) => {
    const normalizedRole = normalizeActiveRole(account.role);
    if (normalizedRole !== 'student') {
      return;
    }
    const nextGrade = account.grade ?? 4;
    const nextClass = account.classCode ?? `${nextGrade}A`;
    setSelectedCurriculumGrade(nextGrade);
    setStudent((prev) => ({
      ...prev,
      id: account.id,
      name: account.name,
      nickname: account.name.split(' ')[0] ?? account.name,
      username: account.username ?? prev.username,
      birthDate: account.birthDate ?? prev.birthDate,
      linkCode: account.linkCode ?? prev.linkCode,
      grade: nextGrade,
      className: `Kelas ${nextClass} · SD`,
      schoolName: account.school || prev.schoolName,
      avatarId: account.avatarId,
      motto: account.motto || prev.motto,
    }));
  };

  // Auth Readiness Gate: dengarkan sesi Firebase Auth agar tetap login saat aplikasi dibuka kembali
  useEffect(() => {
    const unsubscribe = authService.subscribeAuthChanges({
      onAuthResolved: (user, verified) => {
        setAuthUser(user);
        setEmailVerified(verified);
        if (user && verified) {
          setVerificationFeedback(null);
          syncStudentFromAccount(user);
          setCurrentPage((prev) =>
            prev === 'splash' || prev === 'login' || prev === 'register'
              ? getDefaultHomeForRole(user.role)
              : prev
          );
        }
        setAuthReady(true);
      },
    });
    return unsubscribe;
  }, []);

  // Sinkronisasi REAL-TIME lintas perangkat via Cloud Firestore onSnapshot setelah auth siap & terverifikasi
  const authUid = authUser?.id ?? '';
  const authRole = authUser ? normalizeActiveRole(authUser.role) : null;
  const authGrade = authUser?.grade ?? student.grade;
  const authClassCode = authUser?.classCode ?? '';
  const authLinkedIdsKey = (authUser?.linkedStudentIds ?? []).join(',');

  useEffect(() => {
    if (!authUid) {
      setDeletedQuestionIds([]);
      return;
    }
    setDeletedQuestionIds(readPersistedDeletedQuestionIds(authUid));
  }, [authUid]);

  useEffect(() => {
    if (!authReady || !authUid || !authRole || !emailVerified) return;
    const unsubs: (() => void)[] = [];
    const linkedIds = authLinkedIdsKey ? authLinkedIdsKey.split(',').filter(Boolean) : [];

    // 1. Profil akun & preferensi pengguna
    unsubs.push(
      firestoreDataService.subscribeUserProfile(authUid, (updatedAccount) => {
        setAuthUser(updatedAccount);
        if (normalizeActiveRole(updatedAccount.role) === 'student') {
          syncStudentFromAccount(updatedAccount);
        }
      })
    );

    unsubs.push(
      firestoreDataService.subscribeUserPreferences(authUid, (cloudPrefs) => {
        setPreferences(cloudPrefs);
      })
    );

    // 1b. Sinkronisasi materi pembelajaran real-time (/learningMaterials)
    unsubs.push(
      firestoreDataService.subscribeLearningMaterials(
        {
          role: authRole,
          grade: authGrade,
          classCode: authClassCode || `${authGrade}A`,
          assignedClasses: [],
        },
        (materialsFromCloud) => {
          setCloudMaterials(materialsFromCloud);
        }
      )
    );

    // 1c. Sinkronisasi Bank Soal, Upload Soal, Aturan Ujian, & Pengumpulan Jawaban
    unsubs.push(
      firestoreDataService.subscribeAssessmentQuestions(
        {
          role: authRole,
          grade: authGrade,
          assignedClasses: [],
        },
        (questionsFromCloud) => {
          setCloudQuestions(questionsFromCloud);
        }
      )
    );

    if (authRole === 'parent') {
      unsubs.push(
        firestoreDataService.subscribeUploadedFiles(authRole, authUid, (filesFromCloud) => {
          setUploadedFiles(filesFromCloud);
        })
      );
    }

    unsubs.push(
      firestoreDataService.subscribeAssessmentPolicies(
        { role: authRole, grade: authGrade },
        (policiesFromCloud) => {
          setExamPolicies((prev) => ({ ...prev, ...policiesFromCloud }));
        }
      )
    );

    unsubs.push(
      firestoreDataService.subscribeAssessmentSubmissions(
        { role: authRole, uid: authUid, assignedClasses: [] },
        (submissionsFromCloud) => {
          if (submissionsFromCloud.length > 0) {
            setAssessmentSubmissions(submissionsFromCloud);
          }
        }
      )
    );

    // 1d. Sinkronisasi hasil penilaian otomatis (`assessment_results`) khusus siswa;
    // untuk Orang Tua, langganan dipicu hanya setelah dokumen `/parentLinks` terkonfirmasi server.
    if (authRole !== 'parent') {
      unsubs.push(
        firestoreDataService.subscribeAssessmentResults(
          { role: authRole, uid: authUid, linkedStudentIds: linkedIds },
          (resultsFromCloud) => {
            if (resultsFromCloud.length > 0) {
              setAssessmentResults((prev) => {
                const cloudIds = new Set(resultsFromCloud.map((r) => r.resultId));
                return [...resultsFromCloud, ...prev.filter((r) => !cloudIds.has(r.resultId))].slice(0, 100);
              });
            }
          }
        )
      );
    }

    // 1e. Sinkronisasi ambang batas analisis belajar (`diagnosis_thresholds`)
    unsubs.push(
      firestoreDataService.subscribeDiagnosisThresholds((configs) => {
        if (configs.length > 0) {
          setDiagnosisThresholds(configs);
        }
      })
    );

    // 1f. Sinkronisasi Jadwal Belajar harian (`/studySchedules`) untuk Anak & Orang Tua
    unsubs.push(
      firestoreDataService.subscribeStudySchedules(
        { role: authRole, uid: authUid, linkedStudentIds: linkedIds },
        (cloudSchedules) => {
          setStudySchedules((prev) => {
            if (cloudSchedules.length === 0 && prev.length > 0) return prev;
            const sorted = sortStudySchedules(cloudSchedules);
            try {
              localStorage.setItem('ska_study_schedules_v1', JSON.stringify(sorted));
            } catch {
              // ignore storage error
            }
            return sorted;
          });
        }
      )
    );

    // 2. Data permanen khusus ANAK (XP, Bintang, per-mapel, bab, misi, aktivitas, analisis)
    if (authRole === 'student') {
      setStudentDataLoading(true);
      unsubs.push(
        firestoreDataService.subscribeStudentProgress(authUid, (progress) => {
          if (progress) {
            setStudent((prev) => ({
              ...prev,
              id: authUid,
              name: progress.studentName || prev.name,
              nickname: (progress.studentName || prev.name).split(' ')[0] ?? prev.nickname,
              linkCode: progress.linkCode || prev.linkCode,
              grade: progress.grade,
              className: `Kelas ${progress.classCode} · SD`,
              avatarId: progress.avatarId,
              totalXp: progress.totalXp,
              totalStars: progress.totalStars,
              streakDays: progress.streakDays,
              weeklyStudy: progress.weeklyStudy,
            }));
            setSelectedCurriculumGrade(progress.grade);
            setSubjects(progress.subjects);
            setMissions(progress.missions);
          } else {
            setSubjects(createFreshStudentSubjects(INITIAL_SUBJECTS));
            setMissions(createFreshStudentMissions(INITIAL_MISSIONS));
          }
          setStudentDataLoading(false);
        })
      );

      unsubs.push(
        firestoreDataService.subscribeStudentActivities(authUid, (cloudActivities) => {
          setActivities(cloudActivities);
        })
      );

      if (authClassCode) {
        unsubs.push(
          firestoreDataService.subscribeClassMissions('student', [], authClassCode, (missionsFromCloud) => {
            setCloudClassMissions(missionsFromCloud);
          })
        );
      }

      unsubs.push(
        firestoreDataService.subscribeLearningDiagnosisForStudent(authUid, (diag) => {
          if (diag) setCloudStudentDiagnosis(diag);
        })
      );
    }

    // 3. Data permanen khusus ORANG TUA (progres anak terhubung secara real-time)
    if (authRole === 'parent') {
      unsubs.push(
        firestoreDataService.subscribeParentLinkedChildren(
          authUid,
          (linked) => {
            setCloudParentChildren(linked);
          },
          (confirmedIds) => {
            setVerifiedCloudChildIds(confirmedIds);
          }
        )
      );
    } else {
      setVerifiedCloudChildIds([]);
    }

    return () => {
      for (const unsub of unsubs) {
        unsub();
      }
    };
  }, [authReady, authUid, authRole, authGrade, authClassCode, authLinkedIdsKey, emailVerified]);

  // Sinkronisasi diagnosis & hasil evaluasi khusus anak yang tautan `/parentLinks`-nya sudah terkonfirmasi server
  const linkedChildIdsKey = useMemo(() => {
    if (authRole !== 'parent') return '';
    return buildVerifiedParentChildIds(verifiedCloudChildIds).join(',');
  }, [authRole, verifiedCloudChildIds]);

  useEffect(() => {
    if (!authReady || authRole !== 'parent' || !authUid || !emailVerified || !linkedChildIdsKey) return;
    const ids = linkedChildIdsKey.split(',').filter(Boolean).slice(0, 10);
    const unsubs: (() => void)[] = ids.flatMap((childId) => [
      firestoreDataService.subscribeLearningDiagnosisForStudent(childId, (diag) => {
        if (diag) {
          setCloudParentDiagnoses((prev) => ({ ...prev, [childId]: diag }));
        }
      }),
      firestoreDataService.subscribeStudentActivities(childId, (childActs) => {
        setCloudParentActivities((prev) => ({ ...prev, [childId]: childActs }));
      }),
    ]);
    unsubs.push(
      firestoreDataService.subscribeAssessmentResults(
        { role: 'parent', uid: authUid, linkedStudentIds: ids },
        (resultsFromCloud) => {
          if (resultsFromCloud.length > 0) {
            setAssessmentResults((prev) => {
              const cloudIds = new Set(resultsFromCloud.map((r) => r.resultId));
              return [...resultsFromCloud, ...prev.filter((r) => !cloudIds.has(r.resultId))].slice(0, 100);
            });
          }
        }
      )
    );
    return () => {
      for (const unsub of unsubs) unsub();
    };
  }, [authReady, authRole, authUid, emailVerified, linkedChildIdsKey]);

  // Sinkronkan preferensi aksesibilitas ramah anak ke elemen root <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('kids-large-text', preferences.largeText);
    root.classList.toggle('kids-reduced-motion', preferences.reducedMotion);
  }, [preferences.largeText, preferences.reducedMotion]);

  const activeSubject = subjects.find((s) => s.id === selectedSubjectId) ?? subjects[0];
  const activeChapter =
    activeSubject.chapters.find((c) => c.id === selectedChapterId) ?? activeSubject.chapters[0];

  const derivedStudent: StudentProfileData = {
    ...student,
    badges: deriveStudentBadges(INITIAL_STUDENT_PROFILE.badges, student, subjects, activities),
  };

  const handleNavigate = (page: AppPage) => {
    soundFx.click(preferences.soundEnabled);

    // Jika belum login dan mencoba membuka halaman terproteksi, arahkan ke Login
    if (!authUser && page !== 'splash' && page !== 'login' && page !== 'register') {
      setLoginMode('login');
      setCurrentPage('login');
      return;
    }

    // Jika siswa langsung memilih menu "Tantangan", pilih bab kuis paling relevan dari progres nyata
    if (page === 'quiz' && authUser?.role === 'student' && currentPage !== 'learning-material' && currentPage !== 'subject') {
      const challenge = getQuickChallengeTarget(subjects, activities, student.grade);
      if (challenge) {
        setSelectedSubjectId(challenge.subjectId);
        setSelectedChapterId(challenge.chapterId);
      }
    }

    setCurrentPage(page);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const handleAuthSuccess = (
    user: UserAccountInfo,
    createdChild?: ParentChildSummary,
    noticeMessage?: string
  ) => {
    const verified = authService.isEmailVerified();
    setLoginMode('login');
    if (createdChild) {
      setParentChildren((prev) =>
        prev.some((c) => c.linkCode === createdChild.linkCode) ? prev : [createdChild, ...prev]
      );
    }
    setAuthUser(user);
    setEmailVerified(verified);
    if (!verified) {
      setVerificationFeedback({
        type: 'info',
        message:
          noticeMessage ??
          `Tautan verifikasi telah dikirim ke ${user.email}. Silakan buka email tersebut dan klik tautannya sebelum masuk.`,
      });
      return;
    }
    setVerificationFeedback(null);
    soundFx.claim(preferences.soundEnabled);
    syncStudentFromAccount(user);
    setCurrentPage(getDefaultHomeForRole(user.role));
  };

  const handleCheckEmailVerified = async () => {
    try {
      const res = await authService.refreshVerificationStatus();
      if (res.verified && res.user) {
        soundFx.claim(preferences.soundEnabled);
        setEmailVerified(true);
        setAuthUser(res.user);
        setVerificationFeedback(null);
        syncStudentFromAccount(res.user);
        setCurrentPage(getDefaultHomeForRole(res.user.role));
        return;
      }
      setVerificationFeedback({
        type: 'error',
        message:
          'Email masih belum terverifikasi. Pastikan kamu sudah mengklik tautan di kotak masuk atau folder Spam, lalu coba lagi.',
      });
    } catch {
      setVerificationFeedback({
        type: 'error',
        message:
          'Gagal menyinkronkan akun setelah verifikasi. Mohon tunggu sebentar lalu klik "Saya Sudah Verifikasi" sekali lagi.',
      });
    }
  };

  const handleResendVerificationEmail = async (): Promise<{ ok: boolean; message: string }> => {
    const res = await authService.resendVerificationEmail();
    setVerificationFeedback({
      type: res.ok ? 'success' : 'error',
      message: res.message,
    });
    return res;
  };

  const handleQuickSplashRole = (targetRole: UserRole) => {
    const nextPortal: LoginPortal = normalizeActiveRole(targetRole) === 'parent' ? 'parent' : 'student';
    setLoginPortal(nextPortal);
    setLoginMode('login');
    setCurrentPage('login');
  };

  const completedMaterialIds = useMemo(() => {
    const ids = new Set<string>(localCompletedMaterialIds);
    for (const act of activities) {
      if (act.activityType === 'Materi' && act.chapterId) {
        ids.add(act.chapterId);
      }
    }
    return ids;
  }, [activities, localCompletedMaterialIds]);

  const mergedAllMaterials = useMemo(() => {
    return mergeCloudAndCatalogMaterials(DEFAULT_CURRICULUM_MATERIALS, cloudMaterials, new Set());
  }, [cloudMaterials]);

  const handleLogout = async () => {
    soundFx.click(preferences.soundEnabled);
    firestoreDataService.teardownAllListeners();
    setAuthUser(null);
    setEmailVerified(true);
    setVerificationFeedback(null);
    setStudentDataLoading(false);
    setCloudParentChildren([]);
    setVerifiedCloudChildIds([]);
    setCloudClassMissions([]);
    setCloudMaterials([]);
    setCloudQuestions([]);
    setLocalQuestionOverrides({});
    setDeletedQuestionIds([]);
    setUploadedFiles([]);
    setLocalCompletedMaterialIds([]);
    setSelectedMaterialId(null);
    setStudent(createFreshStudentProfile());
    setSubjects(createFreshStudentSubjects(INITIAL_SUBJECTS));
    setMissions(createFreshStudentMissions(INITIAL_MISSIONS));
    setActivities([]);
    setCloudStudentDiagnosis(null);
    setCloudParentDiagnoses({});
    setCloudParentActivities({});
    setSelectedParentChildId('');
    try {
      localStorage.removeItem('ska_selected_parent_child_v1');
    } catch {
      // ignore storage error
    }
    setLoginMode('login');
    setCurrentPage('login');
    await authService.signOut();
  };

  const handleOpenSubject = (subjectId: string) => {
    const found = subjects.find((s) => s.id === subjectId) ?? subjects[0];
    setSelectedSubjectId(found.id);
    setSelectedChapterId(found.chapters[0].id);
    setSelectedMaterialId(null);
    handleNavigate('subject');
  };

  const handleOpenMaterialRecord = (material: LearningMaterialRecord) => {
    const foundSubject = subjects.find((s) => s.id === material.subjectId) ?? subjects[0];
    setSelectedSubjectId(foundSubject.id);
    setSelectedChapterId(foundSubject.chapters[0]?.id ?? activeChapter.id);
    setSelectedMaterialId(material.materialId);
    handleNavigate('learning-material');
  };

  const handleOpenChapterMaterial = (subjectId: string, chapterId: string) => {
    setSelectedSubjectId(subjectId);
    setSelectedChapterId(chapterId);
    setSelectedMaterialId(null);
    handleNavigate('learning-material');
  };

  const handleOpenChapterQuiz = (subjectId: string, chapterId: string) => {
    setSelectedSubjectId(subjectId);
    setSelectedChapterId(chapterId);
    handleNavigate('quiz');
  };

  const handleClaimMission = (missionId: string) => {
    const mission = missions.find((m) => m.id === missionId);
    if (!mission || mission.claimed) return;

    soundFx.claim(preferences.soundEnabled);
    const nextMissions = missions.map((m) => (m.id === missionId ? { ...m, claimed: true } : m));
    const nextStudent: StudentProfileData = {
      ...student,
      totalXp: student.totalXp + mission.xpReward,
      totalStars: student.totalStars + mission.starReward,
      weeklyStudy: bumpTodayWeeklyStudy(student.weeklyStudy, 5, mission.xpReward),
    };
    const subjectName = subjects.find((s) => s.id === mission.subjectId)?.name ?? 'Akademi';
    const newActivity = {
      title: `Klaim Misi: ${mission.title}`,
      subjectId: mission.subjectId,
      subjectName,
      activityType: 'Misi' as const,
      scoreLabel: `+${mission.xpReward} XP`,
      starsEarned: mission.starReward,
    };

    setMissions(nextMissions);
    setStudent(nextStudent);
    setActivities((prev) => [
      {
        id: `act-${Date.now()}`,
        ...newActivity,
        timeAgo: 'Baru saja',
      },
      ...prev,
    ]);

    void firestoreDataService.syncStudentProgressFull({
      student: nextStudent,
      subjects,
      missions: nextMissions,
      newActivity,
    });
  };

  const handleMaterialComplete = (completedRecord?: LearningMaterialRecord) => {
    if (completedRecord) {
      setLocalCompletedMaterialIds((prev) =>
        prev.includes(completedRecord.materialId) ? prev : [...prev, completedRecord.materialId]
      );
    }

    if (authUser?.role !== 'student') return;

    const bonusXp = 25;
    const nextStudent: StudentProfileData = {
      ...student,
      totalXp: student.totalXp + bonusXp,
      totalStars: student.totalStars + 1,
      streakDays: Math.max(1, student.streakDays),
      weeklyStudy: bumpTodayWeeklyStudy(student.weeklyStudy, 8, bonusXp),
    };
    const nextSubjects = subjects.map((subj) => {
      if (subj.id !== activeSubject.id) return subj;
      const nextXp = subj.xp + bonusXp;
      return {
        ...subj,
        xp: nextXp,
        level: Math.max(subj.level, Math.floor(nextXp / 180) + 1),
        masteryPercent: Math.min(100, subj.masteryPercent + 10),
        starsEarned: Math.min(subj.totalStars, subj.starsEarned + 1),
      };
    });
    const nextMissions = missions.map((m) =>
      m.subjectId === activeSubject.id && !m.claimed
        ? { ...m, progress: Math.min(m.target, m.progress + 1) }
        : m
    );
    const activityTitle = completedRecord
      ? `Materi ${completedRecord.subchapterTitle}`
      : `Materi ${activeChapter.title}`;
    const activityRefId = completedRecord ? completedRecord.materialId : activeChapter.id;

    const newActivity = {
      title: activityTitle,
      subjectId: activeSubject.id,
      subjectName: activeSubject.name,
      activityType: 'Materi' as const,
      scoreLabel: `+${bonusXp} XP`,
      starsEarned: 1,
      chapterId: activityRefId,
    };

    setStudent(nextStudent);
    setSubjects(nextSubjects);
    setMissions(nextMissions);
    setActivities((prev) => [
      {
        id: `act-mat-${Date.now()}`,
        ...newActivity,
        timeAgo: 'Baru saja',
      },
      ...prev,
    ]);

    void firestoreDataService.syncStudentProgressFull({
      student: nextStudent,
      subjects: nextSubjects,
      missions: nextMissions,
      newActivity,
    });
  };

  const handleGameComplete = (result: EduGameResult) => {
    if (!authUser || normalizeActiveRole(authUser.role) !== 'student') return;
    soundFx.victory(preferences.soundEnabled);

    const nextStudent: StudentProfileData = {
      ...student,
      totalXp: student.totalXp + result.xpEarned,
      totalStars: student.totalStars + result.starsEarned,
      streakDays: Math.max(1, student.streakDays),
      weeklyStudy: bumpTodayWeeklyStudy(
        student.weeklyStudy,
        Math.max(3, Math.round(result.durationSeconds / 60)),
        result.xpEarned
      ),
    };

    const nextSubjects = subjects.map((subj) => {
      if (subj.id !== result.subjectId) return subj;
      const nextXp = subj.xp + result.xpEarned;
      return {
        ...subj,
        xp: nextXp,
        level: Math.max(subj.level, Math.floor(nextXp / 180) + 1),
        masteryPercent: Math.min(100, subj.masteryPercent + (result.starsEarned >= 2 ? 8 : 4)),
        starsEarned: Math.min(subj.totalStars, subj.starsEarned + result.starsEarned),
      };
    });

    const nextMissions = missions.map((m) =>
      m.subjectId === result.subjectId && !m.claimed
        ? { ...m, progress: Math.min(m.target, m.progress + 1) }
        : m
    );

    const subjectName = subjects.find((s) => s.id === result.subjectId)?.name ?? 'Akademi';
    const newActivity = {
      title: `Game ${result.gameTitle}`,
      subjectId: result.subjectId,
      subjectName,
      activityType: 'Game' as const,
      scoreLabel: `Skor ${result.accuracyPercent}% · +${result.xpEarned} XP`,
      starsEarned: result.starsEarned,
    };

    setStudent(nextStudent);
    setSubjects(nextSubjects);
    setMissions(nextMissions);
    setActivities((prev) => [
      {
        id: `act-game-${Date.now()}`,
        ...newActivity,
        timeAgo: 'Baru saja',
      },
      ...prev,
    ]);

    void firestoreDataService.syncStudentProgressFull({
      student: nextStudent,
      subjects: nextSubjects,
      missions: nextMissions,
      newActivity,
    });
  };

  const handleSaveStudySchedule = async (
    input: StudyScheduleInput,
    scheduleId?: string
  ): Promise<{ ok: boolean; message: string }> => {
    if (!authUser) {
      return { ok: false, message: 'Silakan masuk akun terlebih dahulu.' };
    }
    const actorRole = normalizeActiveRole(authUser.role);
    if (actorRole !== 'parent') {
      return { ok: false, message: 'Hanya akun Orang Tua yang dapat membuat atau mengubah jadwal belajar.' };
    }
    const existingItem = scheduleId
      ? studySchedules.find((item) => item.scheduleId === scheduleId)
      : undefined;
    const targetChild = [...cloudParentChildren, ...parentChildren].find(
      (c) => c.id === input.studentId
    );
    const resolvedStudentName = targetChild?.name ?? 'Anak';
    const subjectName = subjects.find((s) => s.id === input.subjectId)?.name ?? 'Matematika';

    const res = await firestoreDataService.saveStudySchedule({
      scheduleId,
      input,
      actorUid: authUser.id,
      actorRole,
      actorName: authUser.name,
      studentName: resolvedStudentName,
      subjectName,
      existingCompletedDates: existingItem?.completedDates ?? [],
    });

    if (res.ok && res.record) {
      soundFx.claim(preferences.soundEnabled);
      setStudySchedules((prev) => {
        const next = sortStudySchedules([
          res.record!,
          ...prev.filter((item) => item.scheduleId !== res.record!.scheduleId),
        ]);
        try {
          localStorage.setItem('ska_study_schedules_v1', JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    }
    return { ok: res.ok, message: res.message };
  };

  const handleDeleteStudySchedule = async (
    scheduleId: string
  ): Promise<{ ok: boolean; message: string }> => {
    if (!authUser || normalizeActiveRole(authUser.role) !== 'parent') {
      return { ok: false, message: 'Hanya akun Orang Tua yang dapat menghapus jadwal belajar.' };
    }
    const res = await firestoreDataService.deleteStudySchedule(scheduleId);
    if (res.ok) {
      soundFx.click(preferences.soundEnabled);
      setStudySchedules((prev) => {
        const next = prev.filter((item) => item.scheduleId !== scheduleId);
        try {
          localStorage.setItem('ska_study_schedules_v1', JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    }
    return res;
  };

  const handleToggleStudyScheduleToday = async (
    item: StudyScheduleItem,
    dateKey: string
  ): Promise<{ ok: boolean; message: string }> => {
    const updatedItem = toggleScheduleCompletedDate(item, dateKey);
    soundFx.click(preferences.soundEnabled);
    setStudySchedules((prev) => {
      const next = prev.map((s) =>
        s.scheduleId === item.scheduleId ? updatedItem : s
      );
      try {
        localStorage.setItem('ska_study_schedules_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    return firestoreDataService.toggleStudyScheduleCompletedDate(
      item.scheduleId,
      updatedItem.completedDates
    );
  };

  const mergedQuestionBank = useMemo(() => {
    const cloudAndLocal = [...cloudQuestions, ...Object.values(localQuestionOverrides)];
    return mergeAssessmentQuestions(QUESTION_BANK_CATALOG, cloudAndLocal, deletedQuestionIds);
  }, [cloudQuestions, localQuestionOverrides, deletedQuestionIds]);

  const handleSaveQuestion = async (params: {
    questionId?: string;
    input: AssessmentQuestionInput;
  }): Promise<{ ok: boolean; message: string }> => {
    if (!authUser || normalizeActiveRole(authUser.role) !== 'parent') {
      return { ok: false, message: 'Hanya akun Orang Tua yang dapat mengelola Bank Soal.' };
    }
    const res = await firestoreDataService.saveAssessmentQuestion({
      questionId: params.questionId,
      input: params.input,
      authorId: authUser.id,
      authorName: authUser.name,
    });
    if (res.ok && res.record) {
      const savedId = res.record.questionId;
      setLocalQuestionOverrides((prev) => ({
        ...prev,
        [savedId]: res.record!,
      }));
      setDeletedQuestionIds((prev) => {
        if (!prev.includes(savedId)) return prev;
        const next = prev.filter((id) => id !== savedId);
        writePersistedDeletedQuestionIds(authUser.id, next);
        return next;
      });
    }
    return { ok: res.ok, message: res.message };
  };

  const handleDeleteQuestion = async (
    questionId: string
  ): Promise<{ ok: boolean; message: string }> => {
    if (!authUser || normalizeActiveRole(authUser.role) !== 'parent') {
      return { ok: false, message: 'Hanya akun Orang Tua yang dapat menghapus soal.' };
    }
    const res = await firestoreDataService.deleteAssessmentQuestion(questionId);
    if (res.ok) {
      setDeletedQuestionIds((prev) => {
        const next = prev.includes(questionId) ? prev : [...prev, questionId];
        writePersistedDeletedQuestionIds(authUser.id, next);
        return next;
      });
      setLocalQuestionOverrides((prev) => {
        const copy = { ...prev };
        delete copy[questionId];
        return copy;
      });
    }
    return res;
  };

  const handleDeleteAllQuestions = async (): Promise<{ ok: boolean; message: string }> => {
    if (!authUser || normalizeActiveRole(authUser.role) !== 'parent') {
      return { ok: false, message: 'Hanya akun Orang Tua yang dapat menghapus semua soal.' };
    }
    const plan = partitionQuestionsForDeleteAll({
      mergedQuestions: mergedQuestionBank,
      cloudQuestions,
      actorUid: authUser.id,
    });
    if (plan.removableCount === 0 && plan.cloudOtherIds.length === 0) {
      return { ok: true, message: 'Bank soal sudah kosong.' };
    }

    const cloudRes = await firestoreDataService.deleteAssessmentQuestionsBatch(plan.cloudOwnedIds);
    const deletedCloudSet = new Set(cloudRes.deletedIds);
    if (deletedCloudSet.size > 0) {
      setCloudQuestions((prev) => prev.filter((q) => !deletedCloudSet.has(q.questionId)));
    }
    setLocalQuestionOverrides({});

    const nextDeletedIds = Array.from(
      new Set([
        ...deletedQuestionIds,
        ...plan.localAndCatalogIdsToHide,
        ...cloudRes.deletedIds,
      ])
    );
    setDeletedQuestionIds(nextDeletedIds);
    writePersistedDeletedQuestionIds(authUser.id, nextDeletedIds);

    const hiddenCatalogCount = plan.localAndCatalogIdsToHide.filter(
      (id) => !plan.cloudOwnedIds.includes(id)
    ).length;
    const totalRemoved = cloudRes.deletedIds.length + hiddenCatalogCount;
    const totalSkipped = plan.cloudOtherIds.length + cloudRes.skippedIds.length;

    if (totalRemoved === 0 && totalSkipped > 0) {
      return {
        ok: false,
        message: `Tidak ada soal milik Anda yang dapat dihapus. ${totalSkipped} soal dimiliki oleh akun lain sehingga tetap terlindungi.`,
      };
    }

    const parts: string[] = [];
    if (cloudRes.deletedIds.length > 0) {
      parts.push(`${cloudRes.deletedIds.length} soal dihapus dari Cloud`);
    }
    if (hiddenCatalogCount > 0) {
      parts.push(`${hiddenCatalogCount} soal bawaan/lokal dibersihkan`);
    }
    if (totalSkipped > 0) {
      parts.push(`${totalSkipped} soal milik akun lain dilewati`);
    }
    return {
      ok: true,
      message: `Berhasil menghapus Bank Soal: ${parts.join(', ')}.`,
    };
  };

  const handleSaveExamPolicy = async (
    policy: ExamPolicyConfig
  ): Promise<{ ok: boolean; message: string }> => {
    if (!authUser || normalizeActiveRole(authUser.role) !== 'parent') {
      return { ok: false, message: 'Hanya akun Orang Tua yang dapat mengubah aturan latihan & evaluasi.' };
    }
    const res = await firestoreDataService.saveAssessmentPolicy(policy, authUser.id);
    if (res.ok) {
      setExamPolicies((prev) => ({ ...prev, [res.policy.policyId]: res.policy }));
    }
    return { ok: res.ok, message: res.message };
  };

  const handleSeedQuestionBank = async (): Promise<{ ok: boolean; message: string }> => {
    if (!authUser || normalizeActiveRole(authUser.role) !== 'parent') {
      return { ok: false, message: 'Hanya akun Orang Tua yang dapat menyinkronkan Bank Soal.' };
    }
    return firestoreDataService.seedQuestionBankToFirestore({
      questions: mergedQuestionBank,
      actor: { uid: authUser.id, name: authUser.name },
    });
  };

  const handleSaveUploadedFile = async (
    record: UploadedFileRecord
  ): Promise<{ ok: boolean; syncedToCloud?: boolean; message: string }> => {
    if (!authUser || normalizeActiveRole(authUser.role) !== 'parent') {
      return { ok: false, message: 'Hanya akun Orang Tua yang dapat mengunggah file soal.' };
    }
    const res = await firestoreDataService.saveUploadedFileRecord(record);
    if (res.ok) {
      setUploadedFiles((prev) => [
        record,
        ...prev.filter((item) => item.fileId !== record.fileId),
      ]);
    }
    return res;
  };

  const handleDeleteUploadedFile = async (
    fileId: string
  ): Promise<{ ok: boolean; message: string }> => {
    if (!authUser || normalizeActiveRole(authUser.role) !== 'parent') {
      return { ok: false, message: 'Hanya akun Orang Tua yang dapat menghapus arsip file soal.' };
    }
    const existingRecord = uploadedFiles.find((item) => item.fileId === fileId);
    const knownOwnedByCurrentUser = Boolean(
      existingRecord && existingRecord.ownerUid === authUser.id
    );
    const res = await firestoreDataService.deleteUploadedFileRecord(fileId, {
      knownOwnedByCurrentUser,
    });
    if (res.ok) {
      setUploadedFiles((prev) => prev.filter((item) => item.fileId !== fileId));
    }
    return res;
  };

  const handleAssessmentSubmit = async (params: {
    submission: AssessmentSubmissionRecord;
    resultRecord: AssessmentResultRecord;
    summary: AssessmentEvaluationSummary;
    sessionId: string;
  }): Promise<{ ok: boolean; duplicate?: boolean; message?: string }> => {
    const { submission, resultRecord, summary, sessionId } = params;

    // Validasi Tahap 7: Pastikan satu sesi ujian tidak menghasilkan nilai ganda
    const resultSave = await firestoreDataService.saveAssessmentResultToFirestore(resultRecord);
    if (resultSave.duplicate) {
      return { ok: false, duplicate: true, message: resultSave.message };
    }

    await firestoreDataService.submitAssessmentToFirestore(submission, sessionId);
    const nextResultsList = [
      resultRecord,
      ...assessmentResults.filter((r) => r.resultId !== resultRecord.resultId),
    ].slice(0, 100);
    setAssessmentResults(nextResultsList);
    setAssessmentSubmissions((prev) => [submission, ...prev.filter((s) => s.submissionId !== submission.submissionId)].slice(0, 50));

    // Tahap 9: Perbarui & simpan diagnosis belajar secara otomatis setelah evaluasi selesai
    const updatedDiag = computeLearningDiagnosis({
      studentId: resultRecord.studentId,
      studentName: resultRecord.studentName,
      classCode: resultRecord.classCode,
      grade: resultRecord.grade,
      results: nextResultsList,
      questionBank: mergedQuestionBank,
      thresholdConfigs: diagnosisThresholds,
    });
    setCloudStudentDiagnosis(updatedDiag);
    void firestoreDataService.saveLearningDiagnosis(updatedDiag);

    const nextStudent: StudentProfileData = {
      ...student,
      totalXp: student.totalXp + summary.xpEarned,
      totalStars: student.totalStars + summary.starsEarned,
      streakDays: Math.max(1, student.streakDays),
      weeklyStudy: bumpTodayWeeklyStudy(
        student.weeklyStudy,
        Math.max(5, Math.round(submission.durationSeconds / 60)),
        summary.xpEarned
      ),
    };
    const nextSubjects = subjects.map((subj) => {
      if (subj.id !== activeSubject.id) return subj;
      const nextXp = subj.xp + summary.xpEarned;
      const nextMastery = Math.min(
        100,
        subj.masteryPercent + (summary.starsEarned >= 2 ? 18 : summary.starsEarned === 1 ? 10 : 4)
      );
      const nextScore =
        subj.academicScore <= 0
          ? summary.score
          : Math.min(100, Math.round((subj.academicScore + summary.score) / 2));
      const updatedChapters = subj.chapters.map((ch) =>
        ch.id === activeChapter.id
          ? {
              ...ch,
              status: summary.starsEarned >= 1 ? ('completed' as const) : ch.status,
              starsEarned: Math.max(ch.starsEarned, summary.starsEarned),
            }
          : ch
      );
      const unlockedChapters = updatedChapters.map((ch, idx) => {
        if (ch.status === 'locked' && idx > 0 && updatedChapters[idx - 1].status === 'completed') {
          return { ...ch, status: 'active' as const };
        }
        return ch;
      });
      return {
        ...subj,
        xp: nextXp,
        level: Math.max(subj.level, Math.floor(nextXp / 180) + 1),
        masteryPercent: nextMastery,
        academicScore: nextScore,
        starsEarned: Math.min(subj.totalStars, subj.starsEarned + summary.starsEarned),
        chapters: unlockedChapters,
      };
    });
    const nextMissions = missions.map((m) =>
      m.subjectId === activeSubject.id && !m.claimed
        ? { ...m, progress: Math.min(m.target, m.progress + 1) }
        : m
    );
    const modeLabel = ASSESSMENT_MODE_META[submission.mode].title;
    const newActivity = {
      title: `${modeLabel} · ${activeSubject.name}`,
      subjectId: activeSubject.id,
      subjectName: activeSubject.name,
      activityType: 'Kuis' as const,
      scoreLabel:
        submission.resultPolicy === 'teacher-release' &&
        (submission.mode === 'ujian' || submission.mode === 'evaluasi')
          ? 'Terkumpul'
          : `Nilai ${summary.score}`,
      starsEarned: summary.starsEarned,
      chapterId: activeChapter.id,
    };

    setStudent(nextStudent);
    setSubjects(nextSubjects);
    setMissions(nextMissions);
    setActivities((prev) => [
      {
        id: `act-quiz-${Date.now()}`,
        ...newActivity,
        timeAgo: 'Baru saja',
      },
      ...prev,
    ]);

    void firestoreDataService.syncStudentProgressFull({
      student: nextStudent,
      subjects: nextSubjects,
      missions: nextMissions,
      newActivity,
    });

    return { ok: true, duplicate: false, message: resultSave.message };
  };

  const handleGradeAssessmentEssay = async (
    updated: AssessmentResultRecord
  ): Promise<{ ok: boolean; message: string }> => {
    const res = await firestoreDataService.gradeAssessmentResultEssay(updated);
    if (res.ok) {
      const nextResultsList = assessmentResults.map((item) =>
        item.resultId === updated.resultId ? updated : item
      );
      setAssessmentResults(nextResultsList);

      const updatedDiag = computeLearningDiagnosis({
        studentId: updated.studentId,
        studentName: updated.studentName,
        classCode: updated.classCode,
        grade: updated.grade,
        results: nextResultsList,
        questionBank: mergedQuestionBank,
        thresholdConfigs: diagnosisThresholds,
      });
      setCloudParentDiagnoses((prev) => ({ ...prev, [updated.studentId]: updatedDiag }));
      void firestoreDataService.saveLearningDiagnosis(updatedDiag);
    }
    return res;
  };

  const handleRefreshStudentDiagnosis = async () => {
    if (!authUser || authUser.role !== 'student') return;
    setIsRefreshingDiagnosis(true);
    try {
      const computed = computeLearningDiagnosis({
        studentId: authUser.id,
        studentName: authUser.name,
        classCode: authUser.classCode ?? `${student.grade}A`,
        grade: student.grade,
        results: assessmentResults,
        questionBank: mergedQuestionBank,
        thresholdConfigs: diagnosisThresholds,
      });
      setCloudStudentDiagnosis(computed);
      await firestoreDataService.saveLearningDiagnosis(computed);
      soundFx.click(preferences.soundEnabled);
    } finally {
      setIsRefreshingDiagnosis(false);
    }
  };

  const handleSelectParentChild = (childId: string) => {
    setSelectedParentChildId(childId);
    try {
      localStorage.setItem('ska_selected_parent_child_v1', childId);
    } catch {
      // ignore storage error
    }
  };

  const handleUpdateChildDailyLimit = (childId: string, minutes: number) => {
    setParentChildren((prev) =>
      prev.map((c) => (c.id === childId ? { ...c, dailyLimitMinutes: minutes } : c))
    );
    setCloudParentChildren((prev) =>
      prev.map((c) => (c.id === childId ? { ...c, dailyLimitMinutes: minutes } : c))
    );
    void firestoreDataService.updateChildDailyLimit(childId, minutes);
  };

  const handleLinkChildByCode = async (code: string): Promise<{ ok: boolean; message: string }> => {
    if (!authUser || normalizeActiveRole(authUser.role) !== 'parent') {
      return { ok: false, message: 'Hanya akun Orang Tua yang dapat menghubungkan akun anak.' };
    }
    const res = await firestoreDataService.linkChildByCode(authUser.id, code, parentChildren);
    if (!res.ok || !res.linkedChild) {
      return { ok: false, message: res.message };
    }

    const linkedChild = res.linkedChild;
    const currentLinked = authUser.linkedStudentIds ?? [];
    if (currentLinked.includes(linkedChild.id) || cloudParentChildren.some((c) => c.id === linkedChild.id)) {
      return { ok: false, message: `${linkedChild.name} sudah terhubung dengan akunmu.` };
    }

    setCloudParentChildren((prev) =>
      prev.some((c) => c.id === linkedChild.id) ? prev : [...prev, linkedChild]
    );
    setParentChildren((prev) =>
      prev.some((c) => c.id === linkedChild.id) ? prev : [...prev, linkedChild]
    );
    setAuthUser({
      ...authUser,
      linkedStudentIds: [...currentLinked, linkedChild.id],
    });
    handleSelectParentChild(linkedChild.id);
    soundFx.claim(preferences.soundEnabled);

    return { ok: true, message: res.message };
  };

  const handleUpdateProfile = (updates: {
    name: string;
    motto: string;
    avatarId: AvatarId;
    grade?: number;
  }) => {
    if (!authUser) return;
    soundFx.claim(preferences.soundEnabled);
    const nextUser: UserAccountInfo = {
      ...authUser,
      name: updates.name,
      motto: updates.motto,
      avatarId: authUser.role === 'student' ? updates.avatarId : authUser.avatarId,
      grade: updates.grade ?? authUser.grade,
      classCode: authUser.role === 'student' && updates.grade ? `${updates.grade}A` : authUser.classCode,
    };
    setAuthUser(nextUser);
    void authService.updateUserProfile(authUser, updates);

    if (authUser.role === 'student') {
      syncStudentFromAccount(nextUser);
    }
  };

  const handleTogglePreference = (key: keyof UserPreferences) => {
    setPreferences((prev) => {
      const nextValue = !prev[key];
      const nextPrefs: UserPreferences = { ...prev, [key]: nextValue };
      if (key === 'soundEnabled' ? nextValue : prev.soundEnabled) {
        soundFx.click(true);
      }
      if (authUser) {
        void firestoreDataService.saveUserPreferences(authUser.id, nextPrefs);
      }
      return nextPrefs;
    });
  };

  const handleResetDemo = () => {
    soundFx.click(preferences.soundEnabled);
    const freshSubjects = createFreshStudentSubjects(INITIAL_SUBJECTS);
    const freshMissions = createFreshStudentMissions(INITIAL_MISSIONS);
    const resetStudent: StudentProfileData = {
      ...student,
      totalXp: 0,
      totalStars: 0,
      streakDays: 0,
      badges: createFreshStudentBadges(INITIAL_STUDENT_PROFILE.badges),
      weeklyStudy: createFreshWeeklyStudy(),
    };
    setStudent(resetStudent);
    setSubjects(freshSubjects);
    setMissions(freshMissions);
    setActivities([]);
    if (authUser && normalizeActiveRole(authUser.role) === 'student') {
      void firestoreDataService.syncStudentProgressFull({
        student: resetStudent,
        subjects: freshSubjects,
        missions: freshMissions,
        clearActivities: true,
      });
    }
  };

  // Loading state saat Auth Readiness Gate memeriksa sesi Firebase Auth
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F4F7FE] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="font-display text-xl font-bold text-slate-900">Smart Kids Academy</p>
          <p className="text-sm text-slate-600">Memeriksa sesi Firebase Auth...</p>
        </div>
      </div>
    );
  }

  // Wajib verifikasi email sebelum masuk ke halaman akun (setelah daftar, login email belum terverifikasi, atau refresh)
  if (authUser && !emailVerified) {
    return (
      <EmailVerificationGate
        email={authUser.email}
        role={authUser.role}
        feedback={verificationFeedback}
        onCheckVerified={handleCheckEmailVerified}
        onResend={handleResendVerificationEmail}
        onBackToLogin={() => {
          void handleLogout();
        }}
      />
    );
  }

  // Halaman Publik (Splash, Register, Login)
  if (currentPage === 'splash') {
    return (
      <SplashPage
        onNavigate={(page) => {
          if (page === 'login') setLoginMode('login');
          handleNavigate(page);
        }}
        onQuickEnterRole={handleQuickSplashRole}
      />
    );
  }

  if (currentPage === 'register') {
    return (
      <RegisterPage
        key={registerInitialTab}
        availableChildren={parentChildren}
        initialTab={registerInitialTab}
        onNavigate={handleNavigate}
        onRegisterSuccess={(user, createdChild, noticeMessage) =>
          handleAuthSuccess(user, createdChild, noticeMessage)
        }
      />
    );
  }

  if (currentPage === 'login' || !authUser) {
    return (
      <LoginPage
        key={`${loginPortal}-${loginMode}`}
        portal={loginPortal}
        initialMode={loginMode}
        onChangePortal={(nextPortal) => setLoginPortal(nextPortal)}
        onNavigate={(page, registerTab) => {
          if (page === 'register' && registerTab) {
            setRegisterInitialTab(registerTab);
          }
          setLoginMode('login');
          handleNavigate(page);
        }}
        onAuthSuccess={(user) => handleAuthSuccess(user)}
      />
    );
  }

  // Proteksi Rute & Data Scoping Berdasarkan 2 Peran (Anak & Orang Tua)
  const role = normalizeActiveRole(authUser.role);
  const isAuthorized = canAccessPage(role, currentPage, true);

  // Gabungkan anak terhubung dari Firestore + fallback anak yang terhubung berdasarkan ID
  const fallbackScopedChildren = filterChildrenForParent(parentChildren, authUser.linkedStudentIds);
  const scopedChildren = [
    ...cloudParentChildren,
    ...fallbackScopedChildren.filter((fc) => !cloudParentChildren.some((cc) => cc.id === fc.id)),
  ];

  // Diagnosis hidup untuk Anak
  const liveStudentDiagnosis: LearningDiagnosisRecord | null = (() => {
    if (role !== 'student') return null;
    const studentScopedResults = assessmentResults.filter((r) => r.studentId === authUser.id);
    if (studentScopedResults.length === 0 && cloudStudentDiagnosis) {
      return cloudStudentDiagnosis;
    }
    return computeLearningDiagnosis({
      studentId: authUser.id,
      studentName: authUser.name,
      classCode: authUser.classCode ?? `${student.grade}A`,
      grade: student.grade,
      results: studentScopedResults,
      questionBank: mergedQuestionBank,
      thresholdConfigs: diagnosisThresholds,
    });
  })();

  const userSubtitle =
    role === 'student'
      ? `Kelas ${student.grade} SD`
      : `${scopedChildren.length} Anak Terhubung`;

  const visibleMaterials = filterMaterialsForUser(mergedAllMaterials, {
    role,
    grade: student.grade,
    classCode: authUser.classCode ?? `${student.grade}A`,
    assignedClasses: [],
    userId: authUser.id,
  });

  const activeCurriculumGrade = role === 'student' ? student.grade : selectedCurriculumGrade;

  const subjectScopedMaterials = visibleMaterials
    .filter((m) => m.subjectId === activeSubject.id && m.grade === activeCurriculumGrade)
    .sort((a, b) =>
      a.chapterNumber !== b.chapterNumber
        ? a.chapterNumber - b.chapterNumber
        : a.subchapterOrder - b.subchapterOrder
    );

  const activeMaterialRecord = selectedMaterialId
    ? visibleMaterials.find((m) => m.materialId === selectedMaterialId) ?? null
    : null;

  const nextMaterialRecord = (() => {
    if (!activeMaterialRecord) return null;
    const sameSubjectGrade = visibleMaterials
      .filter(
        (m) =>
          m.subjectId === activeMaterialRecord.subjectId &&
          m.grade === activeMaterialRecord.grade
      )
      .sort((a, b) =>
        a.chapterNumber !== b.chapterNumber
          ? a.chapterNumber - b.chapterNumber
          : a.subchapterOrder - b.subchapterOrder
      );
    const idx = sameSubjectGrade.findIndex(
      (m) => m.materialId === activeMaterialRecord.materialId
    );
    return idx >= 0 && idx + 1 < sameSubjectGrade.length ? sameSubjectGrade[idx + 1] : null;
  })();

  const linkedChildIdSet = new Set(scopedChildren.map((c) => c.id));
  const parentScopedAssessmentResults = assessmentResults.filter((r) =>
    linkedChildIdSet.has(r.studentId)
  );
  const parentChildResultsMap = parentScopedAssessmentResults.reduce<
    Record<string, AssessmentResultRecord[]>
  >((acc, rec) => {
    if (!acc[rec.studentId]) acc[rec.studentId] = [];
    acc[rec.studentId].push(rec);
    return acc;
  }, {});
  const activeParentChildId = resolveActiveParentChildId(scopedChildren, selectedParentChildId);
  const activeParentChild =
    scopedChildren.find((c) => c.id === activeParentChildId) ?? scopedChildren[0] ?? null;

  return (
    <AppShell
      currentPage={currentPage}
      role={role}
      userName={authUser.name}
      userSubtitle={userSubtitle}
      avatarId={role === 'student' ? student.avatarId : authUser.avatarId}
      studentStars={student.totalStars}
      linkedChildren={role === 'parent' ? scopedChildren : undefined}
      selectedChildId={role === 'parent' ? activeParentChildId : undefined}
      onSelectChild={role === 'parent' ? handleSelectParentChild : undefined}
      pageTitle={isAuthorized ? PAGE_TITLES[currentPage] : 'Akses Dibatasi'}
      onNavigate={handleNavigate}
      onLogout={() => {
        void handleLogout();
      }}
    >
      {!isAuthorized ? (
        <ProtectedRouteGuard
          role={role}
          attemptedPage={currentPage}
          onReturnHome={handleNavigate}
        />
      ) : (
        <>
          {currentPage === 'student-dashboard' && (
            <StudentDashboardPage
              student={derivedStudent}
              subjects={subjects}
              missions={missions}
              classMissions={cloudClassMissions}
              activities={activities}
              diagnosis={liveStudentDiagnosis}
              isLoading={studentDataLoading}
              onNavigate={handleNavigate}
              onOpenSubject={handleOpenSubject}
              onOpenChapterMaterial={handleOpenChapterMaterial}
              onOpenChapterQuiz={handleOpenChapterQuiz}
              onClaimMission={handleClaimMission}
            />
          )}

          {currentPage === 'learning-world' && (
            <LearningWorldPage
              role={role}
              subjects={subjects}
              materials={visibleMaterials}
              selectedGrade={activeCurriculumGrade}
              studentGrade={student.grade}
              onSelectGrade={(g) => setSelectedCurriculumGrade(g)}
              onOpenSubject={handleOpenSubject}
              onNavigate={handleNavigate}
            />
          )}

          {currentPage === 'subject' && (
            <SubjectPage
              role={role}
              subject={activeSubject}
              activeGrade={activeCurriculumGrade}
              materials={subjectScopedMaterials}
              completedMaterialIds={completedMaterialIds}
              onSelectGrade={(g) => setSelectedCurriculumGrade(g)}
              onBackToWorld={() => handleNavigate('learning-world')}
              onOpenMaterialRecord={handleOpenMaterialRecord}
              onOpenMaterial={handleOpenChapterMaterial}
              onOpenQuiz={handleOpenChapterQuiz}
              onNavigate={handleNavigate}
            />
          )}

          {currentPage === 'learning-material' && (
            <LearningMaterialPage
              key={`${activeSubject.id}-${activeMaterialRecord?.materialId ?? activeChapter.id}`}
              subject={activeSubject}
              chapter={activeChapter}
              materialRecord={activeMaterialRecord}
              nextMaterialRecord={nextMaterialRecord}
              isPreviewMode={role === 'parent'}
              onBackToSubject={() => handleNavigate('subject')}
              onOpenNextMaterial={handleOpenMaterialRecord}
              onStartQuiz={() => handleNavigate('quiz')}
              onMaterialComplete={handleMaterialComplete}
              onPlayChime={() => soundFx.click(preferences.soundEnabled)}
            />
          )}

          {currentPage === 'edu-games' && (
            <EducationalGamesPage
              studentGrade={student.grade}
              studentName={student.name}
              totalStars={student.totalStars}
              onGameComplete={handleGameComplete}
              onNavigate={handleNavigate}
            />
          )}

          {currentPage === 'study-schedule' && (
            <StudySchedulePage
              role={role}
              actorUid={authUser.id}
              studentId={role === 'student' ? authUser.id : (activeParentChild?.id ?? authUser.id)}
              studentName={role === 'student' ? student.name : (activeParentChild?.name ?? 'Anak')}
              linkedChildren={scopedChildren}
              selectedChildId={role === 'parent' ? activeParentChildId : undefined}
              onSelectChild={role === 'parent' ? handleSelectParentChild : undefined}
              subjects={INITIAL_SUBJECTS}
              schedules={studySchedules}
              onSaveSchedule={handleSaveStudySchedule}
              onDeleteSchedule={handleDeleteStudySchedule}
              onToggleCompleteToday={handleToggleStudyScheduleToday}
              onUpdateDailyLimit={role === 'parent' ? handleUpdateChildDailyLimit : undefined}
              onLaunchActivity={(targetPage, subjectId) => {
                setSelectedSubjectId(subjectId);
                handleNavigate(targetPage);
              }}
            />
          )}

          {currentPage === 'question-bank' && (
            <QuestionBankPage
              role={role}
              assignedClasses={['1A', '2A', '3A', '4A', '5A', '6A']}
              subjects={INITIAL_SUBJECTS}
              questions={mergedQuestionBank}
              examPolicies={examPolicies}
              submissions={assessmentSubmissions}
              assessmentResults={parentScopedAssessmentResults}
              uploadedFiles={uploadedFiles}
              actorUid={authUser.id}
              actorName={authUser.name}
              linkedChildGrade={activeParentChild?.grade}
              linkedChildName={activeParentChild?.name}
              onSaveQuestion={handleSaveQuestion}
              onDeleteQuestion={handleDeleteQuestion}
              onDeleteAllQuestions={role === 'parent' ? handleDeleteAllQuestions : undefined}
              onSavePolicy={handleSaveExamPolicy}
              onGradeEssayResult={handleGradeAssessmentEssay}
              onSeedQuestions={handleSeedQuestionBank}
              onSaveUploadedFile={handleSaveUploadedFile}
              onDeleteUploadedFile={handleDeleteUploadedFile}
            />
          )}

          {currentPage === 'quiz' && (
            <QuizPage
              key={`${activeSubject.id}-${student.grade}-quiz`}
              studentId={authUser.id}
              studentName={authUser.name}
              studentGrade={student.grade}
              studentClassCode={authUser.classCode ?? `${student.grade}A`}
              subjects={subjects}
              subject={activeSubject}
              chapter={activeChapter}
              questionBank={mergedQuestionBank}
              examPolicies={examPolicies}
              onSelectSubject={(subjId) => {
                setSelectedSubjectId(subjId);
                const found = subjects.find((s) => s.id === subjId);
                if (found && found.chapters[0]) {
                  setSelectedChapterId(found.chapters[0].id);
                }
              }}
              onLoadSession={(sid) => firestoreDataService.loadAssessmentSession(authUser.id, sid)}
              onSaveSession={(sess: AssessmentSessionRecord) =>
                firestoreDataService.saveAssessmentSession(sess)
              }
              onClearSession={(sid) =>
                firestoreDataService.clearAssessmentSession(authUser.id, sid)
              }
              onSubmitAssessment={handleAssessmentSubmit}
              onBackToSubject={() => handleNavigate('subject')}
              onGoDashboard={() => handleNavigate('student-dashboard')}
              onFeedbackSound={(kind) => {
                if (kind === 'correct') soundFx.correct(preferences.soundEnabled);
                else if (kind === 'wrong') soundFx.wrong(preferences.soundEnabled);
                else soundFx.victory(preferences.soundEnabled);
              }}
            />
          )}

          {currentPage === 'student-progress' && (
            <StudentProgressPage
              student={derivedStudent}
              subjects={subjects}
              assessmentResults={assessmentResults.filter((r) => r.studentId === authUser.id)}
              diagnosis={liveStudentDiagnosis}
              onRefreshDiagnosis={() => {
                void handleRefreshStudentDiagnosis();
              }}
              isRefreshingDiagnosis={isRefreshingDiagnosis}
              onOpenSubject={handleOpenSubject}
            />
          )}

          {currentPage === 'parent-dashboard' && (
            <ParentDashboardPage
              childrenList={scopedChildren}
              selectedChildId={activeParentChildId}
              onSelectChild={handleSelectParentChild}
              childResults={parentChildResultsMap}
              childActivities={cloudParentActivities}
              childDiagnoses={cloudParentDiagnoses}
              onUpdateDailyLimit={handleUpdateChildDailyLimit}
              onLinkChildByCode={handleLinkChildByCode}
              onNavigate={handleNavigate}
            />
          )}

          {currentPage === 'profile' && (
            <ProfilePage
              key={`${role}-${authUser.id}`}
              account={authUser}
              student={derivedStudent}
              linkedChildren={role === 'parent' ? scopedChildren : undefined}
              selectedChildId={role === 'parent' ? activeParentChildId : undefined}
              onSelectChild={role === 'parent' ? handleSelectParentChild : undefined}
              onOpenChildDashboard={
                role === 'parent'
                  ? (childId) => {
                      handleSelectParentChild(childId);
                      handleNavigate('parent-dashboard');
                    }
                  : undefined
              }
              onLinkChildByCode={role === 'parent' ? handleLinkChildByCode : undefined}
              onUpdateProfile={handleUpdateProfile}
            />
          )}

          {currentPage === 'settings' && (
            <SettingsPage
              role={role}
              account={authUser}
              preferences={preferences}
              onTogglePreference={handleTogglePreference}
              onNavigate={handleNavigate}
              onResetDemo={handleResetDemo}
              onLogout={() => {
                void handleLogout();
              }}
            />
          )}
        </>
      )}
    </AppShell>
  );
}
