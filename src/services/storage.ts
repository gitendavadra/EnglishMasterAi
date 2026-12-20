import type {
  AccessContext,
  AIFeedback,
  AuthSession,
  Conversation,
  ConversationMessage,
  InterviewAnswer,
  InterviewQuestion,
  InterviewSession,
  LearningProgress,
  PublicUser,
  SpeakingSession,
  User,
} from '../types/models';

/**
 * Clean data-access layer backed by localStorage.
 * Every entity carries a `userId`, and RBAC rules are enforced inside every
 * read/write/delete method:
 * - A `student` may read, write, and delete only their own records.
 * - An `admin` may view all records across users (and manage their own).
 *
 * Swap this module with HTTP calls when migrating to Flask + PostgreSQL.
 */

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class StorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StorageError';
  }
}

export class AccessDeniedError extends Error {
  constructor(message = 'You do not have permission to access this record.') {
    super(message);
    this.name = 'AccessDeniedError';
  }
}

const STORAGE_PREFIX = 'englishmaster_ai_v1:';

const COLLECTION_KEYS = {
  users: `${STORAGE_PREFIX}users`,
  session: `${STORAGE_PREFIX}session`,
  conversations: `${STORAGE_PREFIX}conversations`,
  messages: `${STORAGE_PREFIX}conversation_messages`,
  interviewSessions: `${STORAGE_PREFIX}interview_sessions`,
  interviewQuestions: `${STORAGE_PREFIX}interview_questions`,
  interviewAnswers: `${STORAGE_PREFIX}interview_answers`,
  feedback: `${STORAGE_PREFIX}ai_feedback`,
  speakingSessions: `${STORAGE_PREFIX}speaking_sessions`,
  learningProgress: `${STORAGE_PREFIX}learning_progress`,
} as const;

/** Safe in-memory fallback when localStorage is unavailable (e.g. unit tests or private mode). */
class MemoryStore implements KeyValueStore {
  private readonly map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

const fallbackStore = new MemoryStore();

function resolveDefaultStore(): KeyValueStore {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Accessing localStorage can throw in sandboxed iframes
  }
  return fallbackStore;
}

let activeStore: KeyValueStore | null = null;

function getStore(): KeyValueStore {
  return activeStore ?? resolveDefaultStore();
}

/** Allow tests to inject an isolated store without mutating browser storage. */
export function setStorageAdapter(adapter: KeyValueStore | null): void {
  activeStore = adapter;
}

function readCollection<T>(key: string): T[] {
  const raw = getStore().getItem(key);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    throw new StorageError('Stored data could not be read cleanly.');
  }
}

function writeCollection<T>(key: string, items: T[]): void {
  try {
    getStore().setItem(key, JSON.stringify(items));
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to persist data locally.';
    throw new StorageError(
      `Local storage write failed (${message}). Check available browser storage.`
    );
  }
}

function readRecord<T>(key: string): T | null {
  const raw = getStore().getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeRecord<T>(key: string, value: T | null): void {
  try {
    if (value === null) {
      getStore().removeItem(key);
      return;
    }
    getStore().setItem(key, JSON.stringify(value));
  } catch {
    throw new StorageError('Unable to update local session data.');
  }
}

function assertReadAccess(ctx: AccessContext, targetUserId: string): void {
  if (ctx.role === 'admin') return;
  if (ctx.userId !== targetUserId) {
    throw new AccessDeniedError();
  }
}

function assertWriteAccess(ctx: AccessContext, targetUserId: string): void {
  if (ctx.userId !== targetUserId && ctx.role !== 'admin') {
    throw new AccessDeniedError('You can only modify your own records.');
  }
}

function filterByAccess<T extends { userId: string }>(
  items: T[],
  ctx: AccessContext
): T[] {
  if (ctx.role === 'admin') return items;
  return items.filter((item) => item.userId === ctx.userId);
}

function upsertOwned<T extends { id: string; userId: string }>(
  key: string,
  ctx: AccessContext,
  record: T
): T {
  assertWriteAccess(ctx, record.userId);
  const items = readCollection<T>(key);
  const existingIndex = items.findIndex((item) => item.id === record.id);
  if (existingIndex >= 0) {
    assertWriteAccess(ctx, items[existingIndex].userId);
    items[existingIndex] = record;
  } else {
    items.push(record);
  }
  writeCollection(key, items);
  return record;
}

function deleteOwned<T extends { id: string; userId: string }>(
  key: string,
  ctx: AccessContext,
  id: string
): boolean {
  const items = readCollection<T>(key);
  const target = items.find((item) => item.id === id);
  if (!target) return false;
  assertWriteAccess(ctx, target.userId);
  writeCollection(
    key,
    items.filter((item) => item.id !== id)
  );
  return true;
}

function toPublicUser(user: User): PublicUser {
  const { passwordHash: _hash, passwordSalt: _salt, ...publicUser } = user;
  return publicUser;
}

export function createEmptyProgress(userId: string): LearningProgress {
  const now = new Date();
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const weeklyActivity = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now);
    date.setDate(now.getDate() - (6 - index));
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const dayOfMonth = String(date.getDate()).padStart(2, '0');
    return {
      day: days[date.getDay()],
      date: `${year}-${month}-${dayOfMonth}`,
      speakingMinutes: 0,
      sessionsCompleted: 0,
    };
  });

  return {
    id: `progress_${userId}`,
    userId,
    totalSpeakingMinutes: 0,
    completedConversations: 0,
    completedInterviews: 0,
    technicalTopicsPracticed: [],
    vocabularyLearned: [],
    commonGrammarMistakes: [],
    weeklyActivity,
    updatedAt: now.toISOString(),
  };
}

/** Internal user account operations used by auth service */
export const userAccountRepo = {
  findByEmail(email: string): User | null {
    const normalized = email.trim().toLowerCase();
    const users = readCollection<User>(COLLECTION_KEYS.users);
    return users.find((u) => u.email.toLowerCase() === normalized) ?? null;
  },

  findById(userId: string): User | null {
    const users = readCollection<User>(COLLECTION_KEYS.users);
    return users.find((u) => u.id === userId) ?? null;
  },

  create(user: User): User {
    const users = readCollection<User>(COLLECTION_KEYS.users);
    const duplicate = users.some(
      (u) => u.email.toLowerCase() === user.email.toLowerCase()
    );
    if (duplicate) {
      throw new StorageError('An account with this email already exists.');
    }
    users.push(user);
    writeCollection(COLLECTION_KEYS.users, users);
    return user;
  },

  update(ctx: AccessContext, updated: User): User {
    assertWriteAccess(ctx, updated.userId);
    const users = readCollection<User>(COLLECTION_KEYS.users);
    const index = users.findIndex((u) => u.id === updated.id);
    if (index < 0) {
      throw new StorageError('Account record was not found.');
    }
    users[index] = updated;
    writeCollection(COLLECTION_KEYS.users, users);
    return updated;
  },

  listPublic(ctx: AccessContext): PublicUser[] {
    const users = readCollection<User>(COLLECTION_KEYS.users);
    if (ctx.role === 'admin') {
      return users.map(toPublicUser);
    }
    return users.filter((u) => u.id === ctx.userId).map(toPublicUser);
  },

  remove(ctx: AccessContext, userId: string): void {
    assertWriteAccess(ctx, userId);
    const users = readCollection<User>(COLLECTION_KEYS.users);
    writeCollection(
      COLLECTION_KEYS.users,
      users.filter((u) => u.id !== userId)
    );
  },
};

export const sessionRepo = {
  get(): AuthSession | null {
    const session = readRecord<AuthSession>(COLLECTION_KEYS.session);
    if (!session) return null;
    if (Date.parse(session.expiresAt) <= Date.now()) {
      writeRecord(COLLECTION_KEYS.session, null);
      return null;
    }
    return session;
  },

  set(session: AuthSession | null): void {
    writeRecord(COLLECTION_KEYS.session, session);
  },
};

export const storageService = {
  conversations: {
    list(ctx: AccessContext): Conversation[] {
      return filterByAccess(
        readCollection<Conversation>(COLLECTION_KEYS.conversations),
        ctx
      ).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    getById(ctx: AccessContext, id: string): Conversation | null {
      const item =
        readCollection<Conversation>(COLLECTION_KEYS.conversations).find(
          (c) => c.id === id
        ) ?? null;
      if (item) assertReadAccess(ctx, item.userId);
      return item;
    },
    save(ctx: AccessContext, record: Conversation): Conversation {
      return upsertOwned(COLLECTION_KEYS.conversations, ctx, record);
    },
    remove(ctx: AccessContext, id: string): boolean {
      const removed = deleteOwned<Conversation>(
        COLLECTION_KEYS.conversations,
        ctx,
        id
      );
      if (removed) {
        const remainingMessages = readCollection<ConversationMessage>(
          COLLECTION_KEYS.messages
        ).filter((m) => m.conversationId !== id);
        writeCollection(COLLECTION_KEYS.messages, remainingMessages);
      }
      return removed;
    },
  },

  messages: {
    listByConversation(
      ctx: AccessContext,
      conversationId: string
    ): ConversationMessage[] {
      const messages = readCollection<ConversationMessage>(
        COLLECTION_KEYS.messages
      ).filter((m) => m.conversationId === conversationId);
      return filterByAccess(messages, ctx).sort((a, b) =>
        a.createdAt.localeCompare(b.createdAt)
      );
    },
    save(
      ctx: AccessContext,
      record: ConversationMessage
    ): ConversationMessage {
      return upsertOwned(COLLECTION_KEYS.messages, ctx, record);
    },
  },

  interviews: {
    list(ctx: AccessContext): InterviewSession[] {
      return filterByAccess(
        readCollection<InterviewSession>(COLLECTION_KEYS.interviewSessions),
        ctx
      ).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    getById(ctx: AccessContext, id: string): InterviewSession | null {
      const item =
        readCollection<InterviewSession>(COLLECTION_KEYS.interviewSessions).find(
          (s) => s.id === id
        ) ?? null;
      if (item) assertReadAccess(ctx, item.userId);
      return item;
    },
    save(ctx: AccessContext, record: InterviewSession): InterviewSession {
      return upsertOwned(COLLECTION_KEYS.interviewSessions, ctx, record);
    },
    listQuestions(
      ctx: AccessContext,
      sessionId: string
    ): InterviewQuestion[] {
      const questions = readCollection<InterviewQuestion>(
        COLLECTION_KEYS.interviewQuestions
      ).filter((q) => q.sessionId === sessionId);
      return filterByAccess(questions, ctx).sort(
        (a, b) => a.orderIndex - b.orderIndex
      );
    },
    saveQuestion(
      ctx: AccessContext,
      record: InterviewQuestion
    ): InterviewQuestion {
      return upsertOwned(COLLECTION_KEYS.interviewQuestions, ctx, record);
    },
    listAnswers(ctx: AccessContext, sessionId: string): InterviewAnswer[] {
      const answers = readCollection<InterviewAnswer>(
        COLLECTION_KEYS.interviewAnswers
      ).filter((a) => a.sessionId === sessionId);
      return filterByAccess(answers, ctx).sort((a, b) =>
        a.createdAt.localeCompare(b.createdAt)
      );
    },
    saveAnswer(ctx: AccessContext, record: InterviewAnswer): InterviewAnswer {
      return upsertOwned(COLLECTION_KEYS.interviewAnswers, ctx, record);
    },
  },

  speakingSessions: {
    list(ctx: AccessContext): SpeakingSession[] {
      return filterByAccess(
        readCollection<SpeakingSession>(COLLECTION_KEYS.speakingSessions),
        ctx
      ).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    save(ctx: AccessContext, record: SpeakingSession): SpeakingSession {
      return upsertOwned(COLLECTION_KEYS.speakingSessions, ctx, record);
    },
  },

  feedback: {
    list(ctx: AccessContext): AIFeedback[] {
      return filterByAccess(
        readCollection<AIFeedback>(COLLECTION_KEYS.feedback),
        ctx
      ).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    save(ctx: AccessContext, record: AIFeedback): AIFeedback {
      return upsertOwned(COLLECTION_KEYS.feedback, ctx, record);
    },
  },

  progress: {
    getForUser(ctx: AccessContext, userId: string): LearningProgress {
      assertReadAccess(ctx, userId);
      const records = readCollection<LearningProgress>(
        COLLECTION_KEYS.learningProgress
      );
      return (
        records.find((record) => record.userId === userId) ??
        createEmptyProgress(userId)
      );
    },
    listAll(ctx: AccessContext): LearningProgress[] {
      return filterByAccess(
        readCollection<LearningProgress>(COLLECTION_KEYS.learningProgress),
        ctx
      );
    },
    save(ctx: AccessContext, record: LearningProgress): LearningProgress {
      return upsertOwned(COLLECTION_KEYS.learningProgress, ctx, record);
    },
  },

  users: {
    list(ctx: AccessContext): PublicUser[] {
      return userAccountRepo.listPublic(ctx);
    },
  },

  /** Delete all learning records belonging to `targetUserId` while preserving or optionally deleting the account. */
  deleteUserData(
    ctx: AccessContext,
    targetUserId: string,
    options?: { deleteAccount?: boolean }
  ): void {
    assertWriteAccess(ctx, targetUserId);

    const removeUserRows = <T extends { userId: string }>(key: string) => {
      const items = readCollection<T>(key);
      writeCollection(
        key,
        items.filter((item) => item.userId !== targetUserId)
      );
    };

    removeUserRows<Conversation>(COLLECTION_KEYS.conversations);
    removeUserRows<ConversationMessage>(COLLECTION_KEYS.messages);
    removeUserRows<InterviewSession>(COLLECTION_KEYS.interviewSessions);
    removeUserRows<InterviewQuestion>(COLLECTION_KEYS.interviewQuestions);
    removeUserRows<InterviewAnswer>(COLLECTION_KEYS.interviewAnswers);
    removeUserRows<AIFeedback>(COLLECTION_KEYS.feedback);
    removeUserRows<SpeakingSession>(COLLECTION_KEYS.speakingSessions);
    removeUserRows<LearningProgress>(COLLECTION_KEYS.learningProgress);

    if (options?.deleteAccount) {
      userAccountRepo.remove(ctx, targetUserId);
      const currentSession = sessionRepo.get();
      if (currentSession?.userId === targetUserId) {
        sessionRepo.set(null);
      }
    }
  },
};
