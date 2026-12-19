import type {
  ConversationTopic,
  DifficultyLevel,
  InterviewType,
  TechnicalTopic,
  UserRole,
} from '../types/models';

export const DIFFICULTY_LABELS: Record<DifficultyLevel, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

export const CONVERSATION_TOPIC_LABELS: Record<ConversationTopic, string> = {
  daily_life: 'Daily Life',
  travel: 'Travel',
  college: 'College',
  workplace: 'Workplace',
};

export const INTERVIEW_TYPE_LABELS: Record<InterviewType, string> = {
  hr: 'HR Interview',
  technical: 'Technical Interview',
  internship: 'Internship',
  fresher: 'Fresher Role',
  project_explanation: 'Project Explanation',
};

export const TECHNICAL_TOPIC_LABELS: Record<TechnicalTopic, string> = {
  python: 'Python',
  java: 'Java',
  c: 'C Programming',
  sql: 'SQL',
  dbms: 'DBMS',
  data_structures: 'Data Structures',
  ai_ml: 'AI & ML',
  react: 'React',
  software_development: 'Software Development',
  personal_projects: 'Personal Projects',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  student: 'Student',
  admin: 'Admin',
};

export function formatShortDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function formatMinutes(seconds: number): string {
  const minutes = Math.max(0, Math.round(seconds / 60));
  return `${minutes} min`;
}

export function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
