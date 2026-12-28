import type { AssessmentQuestionRecord } from '../types/app';

export interface DeleteAllQuestionPlan {
  /** Question IDs stored in Cloud Firestore owned by the current actor (safe to delete in cloud). */
  cloudOwnedIds: string[];
  /** Question IDs stored in Cloud Firestore owned by another user (skipped to preserve ownership rules). */
  cloudOtherIds: string[];
  /** Built-in catalog or local-only question IDs to hide/remove for the current actor. */
  localAndCatalogIdsToHide: string[];
  /** Count of questions that will actually be removed from the actor's Bank Soal view. */
  removableCount: number;
}

export function getDeletedQuestionsStorageKey(uid: string): string {
  const safeUid = uid.trim() || 'guest';
  return `ska_deleted_questions_${safeUid}`;
}

export function chunkIds(ids: string[], chunkSize = 150): string[][] {
  const safeSize = Math.max(1, Math.min(450, Math.floor(chunkSize)));
  const result: string[][] = [];
  for (let i = 0; i < ids.length; i += safeSize) {
    result.push(ids.slice(i, i + safeSize));
  }
  return result;
}

export function partitionQuestionsForDeleteAll(params: {
  mergedQuestions: AssessmentQuestionRecord[];
  cloudQuestions: AssessmentQuestionRecord[];
  actorUid: string;
}): DeleteAllQuestionPlan {
  const cloudById = new Map<string, AssessmentQuestionRecord>();
  for (const q of params.cloudQuestions) {
    cloudById.set(q.questionId, q);
  }

  const cloudOwnedIds: string[] = [];
  const cloudOtherIds: string[] = [];
  const localAndCatalogIdsToHide: string[] = [];
  const seenCloud = new Set<string>();

  for (const q of params.cloudQuestions) {
    if (seenCloud.has(q.questionId)) continue;
    seenCloud.add(q.questionId);
    if (q.authorId === params.actorUid) {
      cloudOwnedIds.push(q.questionId);
    } else {
      cloudOtherIds.push(q.questionId);
    }
  }

  const seenHidden = new Set<string>();
  for (const q of params.mergedQuestions) {
    if (seenCloud.has(q.questionId)) {
      if (q.authorId === params.actorUid && !seenHidden.has(q.questionId)) {
        seenHidden.add(q.questionId);
        localAndCatalogIdsToHide.push(q.questionId);
      }
      continue;
    }
    if (!seenHidden.has(q.questionId)) {
      seenHidden.add(q.questionId);
      localAndCatalogIdsToHide.push(q.questionId);
    }
  }

  return {
    cloudOwnedIds,
    cloudOtherIds,
    localAndCatalogIdsToHide,
    removableCount: new Set([...cloudOwnedIds, ...localAndCatalogIdsToHide]).size,
  };
}

export function readPersistedDeletedQuestionIds(uid: string): string[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(getDeletedQuestionsStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(new Set(parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)));
  } catch {
    return [];
  }
}

export function writePersistedDeletedQuestionIds(uid: string, ids: string[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const unique = Array.from(new Set(ids.filter((item) => item.trim().length > 0)));
    if (unique.length === 0) {
      window.localStorage.removeItem(getDeletedQuestionsStorageKey(uid));
    } else {
      window.localStorage.setItem(getDeletedQuestionsStorageKey(uid), JSON.stringify(unique));
    }
  } catch {
    // Ignore storage quota/access errors gracefully.
  }
}
