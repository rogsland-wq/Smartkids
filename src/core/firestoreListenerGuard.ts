/**
 * Pure guards & listener lifecycle helpers for Cloud Firestore real-time subscriptions.
 * Prevents latency-compensation permission races (e.g., parentLinks -> studentProgress / learning_diagnoses)
 * and stale onSnapshot permission errors during logout or account switches.
 */

export interface ParentLinkConfirmationInput {
  docId: string;
  parentUid: string;
  studentId: string;
  hasPendingWrites: boolean;
}

/**
 * Verifies a `/parentLinks/{linkId}` snapshot document is confirmed by the Firestore server
 * and matches the exact composite key `{parentUid}_{studentId}` checked by `isParentOf(studentId)`
 * in `firestore.rules`.
 */
export function isConfirmedParentLinkDoc(input: ParentLinkConfirmationInput): boolean {
  const parentUid = input.parentUid.trim();
  const studentId = input.studentId.trim();
  const docId = input.docId.trim();

  if (!parentUid || !studentId || !docId) {
    return false;
  }
  if (input.hasPendingWrites) {
    return false;
  }
  return docId === `${parentUid}_${studentId}`;
}

export interface StaleListenerErrorInput {
  expectedUid: string;
  currentUid: string | null | undefined;
  isDisposed: boolean;
}

/**
 * Returns true ONLY when an `onSnapshot` error fired after the listener was already disposed
 * or after Firebase Auth switched/cleared the active user UID.
 * Returns false for genuine permission errors belonging to the currently active session so
 * `handleFirestoreError` still reports real rule issues.
 */
export function shouldIgnoreStaleListenerError(input: StaleListenerErrorInput): boolean {
  if (input.isDisposed) {
    return true;
  }
  if (!input.expectedUid) {
    return true;
  }
  return (input.currentUid ?? null) !== input.expectedUid;
}

/**
 * Deduplicates, validates, sorts, and caps verified linked student IDs to Firestore's `in` query limit (10).
 */
export function buildVerifiedParentChildIds(confirmedIds: readonly string[], maxCount = 10): string[] {
  const unique = new Set<string>();
  for (const rawId of confirmedIds) {
    const clean = rawId.trim();
    if (clean && /^[a-zA-Z0-9_-]{1,128}$/.test(clean)) {
      unique.add(clean);
    }
  }
  return Array.from(unique).sort().slice(0, Math.max(0, maxCount));
}

export interface ListenerRegistry {
  register(unsub: () => void): () => void;
  teardownAll(): void;
  size(): number;
}

/**
 * Tracks active Firestore `onSnapshot` unsubscribe callbacks so auth transitions (logout, login,
 * register, account switch) can detach every active listener synchronously before Firebase Auth
 * mutates `auth.currentUser`.
 */
export function createListenerRegistry(): ListenerRegistry {
  const active = new Set<() => void>();

  return {
    register(unsub: () => void): () => void {
      let called = false;
      const wrapped = () => {
        if (called) return;
        called = true;
        active.delete(wrapped);
        try {
          unsub();
        } catch {
          // Ignore double-unsubscribe errors from SDK cleanup
        }
      };
      active.add(wrapped);
      return wrapped;
    },

    teardownAll(): void {
      const snapshot = Array.from(active);
      active.clear();
      for (const unsub of snapshot) {
        try {
          unsub();
        } catch {
          // Ignore individual teardown failures
        }
      }
    },

    size(): number {
      return active.size;
    },
  };
}

/**
 * Validates Firestore document ID format for `/uploaded_files/{fileId}` archives.
 */
export function isValidUploadedFileId(fileId: string): boolean {
  return /^[a-zA-Z0-9_-]{3,128}$/.test(fileId);
}

export interface UploadedFileDeleteFallbackInput {
  isPermissionDenied: boolean;
  knownOwnedByCurrentUser: boolean;
  existsInOwnerCloudList: boolean;
}

/**
 * Returns true ONLY when a `deleteDoc` permission-denied occurred on a record previously known
 * to belong to the current user AND the owner's fresh cloud query confirms the document is no
 * longer present (e.g., double-click race, already deleted on another device, or local-only entry).
 * Genuine permission errors for existing or foreign documents still return false so they fail loudly.
 */
export function shouldTreatUploadedFileDeleteAsAlreadyRemoved(
  input: UploadedFileDeleteFallbackInput
): boolean {
  return (
    input.isPermissionDenied &&
    input.knownOwnedByCurrentUser &&
    !input.existsInOwnerCloudList
  );
}

