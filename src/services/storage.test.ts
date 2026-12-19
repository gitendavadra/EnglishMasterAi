import { beforeEach, describe, expect, it } from 'vitest';
import {
  AccessDeniedError,
  setStorageAdapter,
  storageService,
  type KeyValueStore,
} from './storage';
import type { Conversation } from '../types/models';

function createMemoryStore(): KeyValueStore {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

describe('storageService RBAC enforcement', () => {
  const studentA = { userId: 'student_a', role: 'student' as const };
  const studentB = { userId: 'student_b', role: 'student' as const };
  const admin = { userId: 'admin_1', role: 'admin' as const };

  const convA: Conversation = {
    id: 'conv_a',
    userId: 'student_a',
    title: 'Workplace introduction',
    topic: 'workplace',
    difficulty: 'intermediate',
    messageCount: 2,
    durationSeconds: 180,
    status: 'completed',
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:05:00.000Z',
  };

  const convB: Conversation = {
    ...convA,
    id: 'conv_b',
    userId: 'student_b',
    title: 'Travel plans',
    topic: 'travel',
  };

  beforeEach(() => {
    setStorageAdapter(createMemoryStore());
  });

  it('scopes student reads strictly to their own records', () => {
    storageService.conversations.save(studentA, convA);
    storageService.conversations.save(studentB, convB);

    expect(storageService.conversations.list(studentA).map((c) => c.id)).toEqual([
      'conv_a',
    ]);
    expect(storageService.conversations.list(studentB).map((c) => c.id)).toEqual([
      'conv_b',
    ]);
  });

  it('allows admin to view records across all students', () => {
    storageService.conversations.save(studentA, convA);
    storageService.conversations.save(studentB, convB);

    const all = storageService.conversations.list(admin);
    expect(all).toHaveLength(2);
    expect(all.map((c) => c.id).sort()).toEqual(['conv_a', 'conv_b']);
  });

  it('throws AccessDeniedError when a student attempts cross-user read, write, or delete', () => {
    storageService.conversations.save(studentA, convA);

    expect(() =>
      storageService.conversations.getById(studentB, 'conv_a')
    ).toThrow(AccessDeniedError);

    expect(() =>
      storageService.conversations.save(studentB, { ...convA, title: 'Hijack' })
    ).toThrow(AccessDeniedError);

    expect(() =>
      storageService.conversations.remove(studentB, 'conv_a')
    ).toThrow(AccessDeniedError);
  });

  it('deletes all records for a user without touching other users', () => {
    storageService.conversations.save(studentA, convA);
    storageService.conversations.save(studentB, convB);

    storageService.deleteUserData(studentA, studentA.userId);

    expect(storageService.conversations.list(studentA)).toHaveLength(0);
    expect(storageService.conversations.list(studentB)).toHaveLength(1);
  });
});
