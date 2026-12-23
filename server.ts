import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT || 3000);
const DEFAULT_GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-helium';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const VALID_TOPICS = new Set(['daily_life', 'travel', 'college', 'workplace']);
const VALID_DIFFICULTIES = new Set(['beginner', 'intermediate', 'advanced']);
const VALID_INTERVIEW_TYPES = new Set([
  'hr',
  'technical',
  'internship',
  'fresher',
  'project_explanation',
]);
const VALID_TECHNICAL_TOPICS = new Set([
  'python',
  'java',
  'c',
  'sql',
  'dbms',
  'data_structures',
  'ai_ml',
  'react',
  'software_development',
  'personal_projects',
]);

const TECHNICAL_TOPIC_DESCRIPTIONS: Record<string, string> = {
  python: 'Python programming concepts (data types, generators, decorators, OOP, GIL, memory management, async/await)',
  java: 'Java programming concepts (OOP, JVM/JRE/JDK, collections, multithreading, exceptions, garbage collection)',
  c: 'C programming concepts (pointers, memory allocation, stack vs heap, structs, compilation pipeline, undefined behavior)',
  sql: 'SQL queries and concepts (joins, indexing, subqueries, window functions, transactions, query optimization)',
  dbms: 'DBMS concepts (normalization, ACID properties, concurrency control, locking, B-trees, ER modeling)',
  data_structures: 'Data Structures & Algorithms (arrays, linked lists, trees, graphs, hash maps, sorting, time/space complexity)',
  ai_ml: 'AI & Machine Learning concepts (supervised vs unsupervised learning, overfitting, bias-variance, evaluation metrics, transformers)',
  react: 'React concepts (components, hooks, state management, virtual DOM, reconciliation, rendering optimization)',
  software_development: 'Software engineering concepts (REST APIs, Git workflows, testing, CI/CD, design patterns, debugging)',
  personal_projects: 'explaining a student personal project (problem statement, architecture, tech stack choices, challenges, impact)',
};

const INTERVIEW_TYPE_DESCRIPTIONS: Record<string, string> = {
  hr: 'HR & behavioral interview covering motivation, teamwork, strengths, weaknesses, and communication',
  technical: 'technical interview covering core CS fundamentals, problem solving, debugging, and trade-offs',
  internship: 'internship interview suited for college students covering coursework, learning agility, and curiosity',
  fresher: 'entry-level fresher campus placement interview blending fundamentals, projects, and readiness',
  project_explanation: 'project deep-dive interview asking about architecture, decisions, challenges, and personal contributions',
};

const TOPIC_DESCRIPTIONS: Record<string, string> = {
  daily_life: 'everyday life, routines, hobbies, food, and casual plans',
  travel: 'airports, hotels, asking for directions, sightseeing, and trip planning',
  college: 'classes, campus clubs, exams, group projects, and talking to professors',
  workplace: 'team standups, meetings, emails, collaborating with colleagues, and career growth',
};

const DIFFICULTY_INSTRUCTIONS: Record<string, string> = {
  beginner:
    'Use simple, everyday words and short, clear sentences (1-2 sentences). Avoid idioms. Give gentle, easy-to-follow grammar explanations.',
  intermediate:
    'Use natural conversational English with moderate vocabulary and clear structure (2-3 sentences). Introduce 1-2 useful phrases naturally.',
  advanced:
    'Use fluent, articulate, workplace-ready English with nuanced vocabulary and natural phrasing (2-4 sentences). Offer sharper stylistic upgrades in your correction.',
};

interface IncomingHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

function mapGeminiError(error: unknown): { status: number; message: string } {
  const status =
    typeof error === 'object' && error !== null && 'status' in error
      ? Number((error as { status?: number }).status) || 500
      : 500;
  const message =
    status === 429
      ? 'Rate limit reached. Please wait a moment and try again.'
      : status === 503
        ? `The AI model ("${DEFAULT_GEMINI_MODEL}") is temporarily experiencing high demand. Please wait a moment and retry.`
        : status === 404
          ? `Configured Gemini model "${DEFAULT_GEMINI_MODEL}" was not found.`
          : status === 401 || status === 403
            ? 'Gemini API key was rejected. Check GEMINI_API_KEY in Settings > Secrets.'
            : 'Unable to reach Gemini right now. Please try again.';
  return { status, message };
}

function parseHistory(raw: unknown): IncomingHistoryTurn[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(-16)
    .filter(
      (item): item is IncomingHistoryTurn =>
        typeof item === 'object' &&
        item !== null &&
        ((item as { role?: unknown }).role === 'user' ||
          (item as { role?: unknown }).role === 'assistant') &&
        typeof (item as { content?: unknown }).content === 'string' &&
        (item as { content: string }).content.trim().length > 0
    )
    .map((item) => ({
      role: item.role,
      content: item.content.trim().slice(0, 1500),
    }));
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      model: DEFAULT_GEMINI_MODEL,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  // Base server-side Gemini Interactions endpoint ready for practice features.
  // Keeping GEMINI_API_KEY strictly on the server ensures keys never reach the browser.
  app.post('/api/ai/ping', async (_req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: DEFAULT_GEMINI_MODEL,
        input: 'Respond with the single word: ready',
        store: false,
      });
      res.json({
        model: DEFAULT_GEMINI_MODEL,
        reply: interaction.output_text ?? '',
      });
    } catch (error: unknown) {
      const mapped = mapGeminiError(error);
      console.error('[api/ai/ping] Gemini request failed:', mapped.status, error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/ai/conversation', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      mode?: unknown;
      topic?: unknown;
      difficulty?: unknown;
      userMessage?: unknown;
      history?: unknown;
    };

    const mode = body.mode === 'start' ? 'start' : 'turn';
    const topic = typeof body.topic === 'string' ? body.topic : '';
    const difficulty = typeof body.difficulty === 'string' ? body.difficulty : '';
    const userMessage =
      typeof body.userMessage === 'string' ? body.userMessage.trim() : '';

    if (!VALID_TOPICS.has(topic)) {
      res.status(400).json({ error: 'Invalid conversation topic.' });
      return;
    }
    if (!VALID_DIFFICULTIES.has(difficulty)) {
      res.status(400).json({ error: 'Invalid difficulty level.' });
      return;
    }
    if (mode === 'turn' && !userMessage) {
      res.status(400).json({ error: 'Please enter or speak a message before sending.' });
      return;
    }
    if (userMessage.length > 2000) {
      res.status(400).json({ error: 'Message must be 2000 characters or fewer.' });
      return;
    }

    const history = parseHistory(body.history);
    const topicDesc = TOPIC_DESCRIPTIONS[topic];
    const diffGuide = DIFFICULTY_INSTRUCTIONS[difficulty];

    const systemInstruction = [
      'You are EnglishMaster AI, a warm, encouraging English-speaking coach for college students and freshers.',
      `Topic: ${topic.replace('_', ' ')} (${topicDesc}).`,
      `Difficulty level: ${difficulty}. ${diffGuide}`,
      'Always keep the conversation natural and end with one engaging follow-up question to keep the student speaking.',
      mode === 'start'
        ? 'Start a fresh conversation with a friendly greeting and one simple opening question about the topic. Set correction to null.'
        : 'Respond directly in context to the student\'s latest message AND provide careful grammar feedback on their latest message in the correction object. If their sentence is already grammatically sound, still polish it gently, explain why it works well, offer 1-3 useful vocabulary upgrades, and set mistakeCategory to "None" or a concise label such as "Articles", "Verb tense", "Prepositions", "Subject-verb agreement", "Word choice", or "Sentence structure".',
      'Do NOT claim to measure pronunciation or speaking confidence.',
    ].join(' ');

    const transcriptLines = history.map(
      (turn) => `${turn.role === 'user' ? 'Student' : 'Coach'}: ${turn.content}`
    );

    const promptText =
      mode === 'start'
        ? `Begin a new ${difficulty}-level English practice conversation about ${topic.replace('_', ' ')}.`
        : [
            transcriptLines.length > 0
              ? `Conversation so far:\n${transcriptLines.join('\n')}`
              : 'This is the first message from the student.',
            `Latest student message:\n${userMessage}`,
            'Reply in context and evaluate the latest student message.',
          ].join('\n\n');

    try {
      const interaction = await ai.interactions.create({
        model: DEFAULT_GEMINI_MODEL,
        input: promptText,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              reply: {
                type: 'string',
                description: 'Natural conversational reply ending with one follow-up question.',
              },
              correction: {
                type: 'object',
                nullable: true,
                description: 'Grammar and vocabulary feedback for the latest student message, or null when starting a conversation.',
                properties: {
                  originalSentence: { type: 'string' },
                  correctedSentence: { type: 'string' },
                  explanation: { type: 'string' },
                  betterVocabulary: {
                    type: 'array',
                    items: { type: 'string' },
                  },
                  improvedSentence: { type: 'string' },
                  mistakeCategory: {
                    type: 'string',
                    description: 'Short category like Verb tense, Articles, Prepositions, Word choice, Sentence structure, or None.',
                  },
                },
                required: [
                  'originalSentence',
                  'correctedSentence',
                  'explanation',
                  'betterVocabulary',
                  'improvedSentence',
                  'mistakeCategory',
                ],
              },
            },
            required: ['reply'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({
          error: 'Gemini returned an empty response. Please try again.',
        });
        return;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        console.error('[api/ai/conversation] Invalid JSON from Gemini:', rawText);
        res.status(502).json({
          error: 'Received an unexpected response format from Gemini. Please retry.',
        });
        return;
      }

      res.json(parsed);
    } catch (error: unknown) {
      const mapped = mapGeminiError(error);
      console.error('[api/ai/conversation] Gemini request failed:', mapped.status, error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/ai/interview/start', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      type?: unknown;
      difficulty?: unknown;
      targetRole?: unknown;
    };

    const type = typeof body.type === 'string' ? body.type : '';
    const difficulty = typeof body.difficulty === 'string' ? body.difficulty : '';
    const targetRole =
      typeof body.targetRole === 'string' && body.targetRole.trim()
        ? body.targetRole.trim().slice(0, 80)
        : 'Software Engineer Fresher';

    if (!VALID_INTERVIEW_TYPES.has(type)) {
      res.status(400).json({ error: 'Invalid interview type.' });
      return;
    }
    if (!VALID_DIFFICULTIES.has(difficulty)) {
      res.status(400).json({ error: 'Invalid difficulty level.' });
      return;
    }

    const systemInstruction = [
      'You are a realistic, supportive campus interviewer conducting a mock interview for college students and freshers.',
      `Interview format: ${INTERVIEW_TYPE_DESCRIPTIONS[type]}.`,
      `Target role: ${targetRole}. Difficulty: ${difficulty}.`,
      'Ask exactly ONE clear, concise opening interview question. Do NOT include multiple questions or preamble beyond a brief natural transition.',
    ].join(' ');

    try {
      const interaction = await ai.interactions.create({
        model: DEFAULT_GEMINI_MODEL,
        input: `Generate question 1 for a ${difficulty} ${type.replace('_', ' ')} interview for a ${targetRole} candidate.`,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              questionText: { type: 'string' },
              focusArea: { type: 'string' },
              isFollowUp: { type: 'boolean' },
            },
            required: ['questionText', 'focusArea', 'isFollowUp'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini returned an empty question. Please retry.' });
        return;
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        console.error('[api/ai/interview/start] Invalid JSON:', rawText);
        res.status(502).json({ error: 'Unexpected format from Gemini. Please retry.' });
        return;
      }
      res.json(parsed);
    } catch (error: unknown) {
      const mapped = mapGeminiError(error);
      console.error('[api/ai/interview/start] Gemini request failed:', mapped.status, error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/ai/interview/evaluate', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      type?: unknown;
      difficulty?: unknown;
      targetRole?: unknown;
      questionText?: unknown;
      answerText?: unknown;
      currentIndex?: unknown;
      totalQuestions?: unknown;
      previousTurns?: unknown;
    };

    const type = typeof body.type === 'string' ? body.type : '';
    const difficulty = typeof body.difficulty === 'string' ? body.difficulty : '';
    const targetRole =
      typeof body.targetRole === 'string' && body.targetRole.trim()
        ? body.targetRole.trim().slice(0, 80)
        : 'Software Engineer Fresher';
    const questionText =
      typeof body.questionText === 'string' ? body.questionText.trim().slice(0, 1000) : '';
    const answerText =
      typeof body.answerText === 'string' ? body.answerText.trim().slice(0, 3000) : '';
    const currentIndex = Number(body.currentIndex);
    const totalQuestions = Number(body.totalQuestions);

    if (!VALID_INTERVIEW_TYPES.has(type)) {
      res.status(400).json({ error: 'Invalid interview type.' });
      return;
    }
    if (!VALID_DIFFICULTIES.has(difficulty)) {
      res.status(400).json({ error: 'Invalid difficulty level.' });
      return;
    }
    if (!questionText || !answerText) {
      res.status(400).json({ error: 'Please provide an answer before submitting.' });
      return;
    }
    if (
      !Number.isInteger(currentIndex) ||
      !Number.isInteger(totalQuestions) ||
      currentIndex < 1 ||
      totalQuestions < 1 ||
      totalQuestions > 10 ||
      currentIndex > totalQuestions
    ) {
      res.status(400).json({ error: 'Invalid interview progress counter.' });
      return;
    }

    const needsNextQuestion = currentIndex < totalQuestions;
    const previousTurns = Array.isArray(body.previousTurns)
      ? body.previousTurns
          .slice(-8)
          .filter(
            (t): t is { question: string; answer: string } =>
              typeof t === 'object' &&
              t !== null &&
              typeof (t as { question?: unknown }).question === 'string' &&
              typeof (t as { answer?: unknown }).answer === 'string'
          )
          .map((t) => `Q: ${t.question.slice(0, 400)}\nA: ${t.answer.slice(0, 600)}`)
      : [];

    const criterionSchema = {
      type: 'object',
      properties: {
        score: { type: 'integer', minimum: 1, maximum: 10 },
        reason: { type: 'string' },
      },
      required: ['score', 'reason'],
    };

    const systemInstruction = [
      'You are an experienced, fair interview evaluator coaching college students and freshers.',
      `Interview format: ${INTERVIEW_TYPE_DESCRIPTIONS[type]}. Target role: ${targetRole}. Difficulty: ${difficulty}.`,
      'Evaluate the candidate answer strictly on five criteria scored from 1 to 10 (integer) with concise, actionable reasons: grammar, vocabulary, relevance, clarity, and answerStructure.',
      'Be honest and encouraging; never invent pronunciation or confidence scores.',
      needsNextQuestion
        ? `Also provide nextQuestion (question ${currentIndex + 1} of ${totalQuestions}). Ask a single natural follow-up question probing their last answer if appropriate (set isFollowUp: true), or move to a fresh relevant interview question (isFollowUp: false).`
        : 'This is the final question, so set nextQuestion to null.',
    ].join(' ');

    const promptText = [
      previousTurns.length > 0
        ? `Earlier Q&A:\n${previousTurns.join('\n---\n')}`
        : 'This was the first question.',
      `Current question (${currentIndex} of ${totalQuestions}):\n${questionText}`,
      `Candidate answer:\n${answerText}`,
    ].join('\n\n');

    try {
      const interaction = await ai.interactions.create({
        model: DEFAULT_GEMINI_MODEL,
        input: promptText,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              evaluation: {
                type: 'object',
                properties: {
                  grammar: criterionSchema,
                  vocabulary: criterionSchema,
                  relevance: criterionSchema,
                  clarity: criterionSchema,
                  answerStructure: criterionSchema,
                  feedbackSummary: { type: 'string' },
                  improvedAnswerExample: { type: 'string' },
                },
                required: [
                  'grammar',
                  'vocabulary',
                  'relevance',
                  'clarity',
                  'answerStructure',
                  'feedbackSummary',
                  'improvedAnswerExample',
                ],
              },
              nextQuestion: {
                type: 'object',
                nullable: true,
                properties: {
                  questionText: { type: 'string' },
                  focusArea: { type: 'string' },
                  isFollowUp: { type: 'boolean' },
                },
                required: ['questionText', 'focusArea', 'isFollowUp'],
              },
            },
            required: ['evaluation'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini returned an empty evaluation. Please retry.' });
        return;
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        console.error('[api/ai/interview/evaluate] Invalid JSON:', rawText);
        res.status(502).json({ error: 'Unexpected evaluation format from Gemini. Please retry.' });
        return;
      }
      res.json(parsed);
    } catch (error: unknown) {
      const mapped = mapGeminiError(error);
      console.error('[api/ai/interview/evaluate] Gemini request failed:', mapped.status, error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/ai/interview/report', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      type?: unknown;
      difficulty?: unknown;
      targetRole?: unknown;
      entries?: unknown;
    };

    const type = typeof body.type === 'string' ? body.type : '';
    const difficulty = typeof body.difficulty === 'string' ? body.difficulty : '';
    const targetRole =
      typeof body.targetRole === 'string' && body.targetRole.trim()
        ? body.targetRole.trim().slice(0, 80)
        : 'Software Engineer Fresher';

    if (!VALID_INTERVIEW_TYPES.has(type) || !VALID_DIFFICULTIES.has(difficulty)) {
      res.status(400).json({ error: 'Invalid interview details.' });
      return;
    }

    const entries = Array.isArray(body.entries)
      ? body.entries
          .slice(0, 10)
          .filter(
            (e): e is {
              question: string;
              answer: string;
              averageScore: number;
              feedbackSummary: string;
            } =>
              typeof e === 'object' &&
              e !== null &&
              typeof (e as { question?: unknown }).question === 'string' &&
              typeof (e as { answer?: unknown }).answer === 'string' &&
              typeof (e as { averageScore?: unknown }).averageScore === 'number' &&
              typeof (e as { feedbackSummary?: unknown }).feedbackSummary === 'string'
          )
      : [];

    if (entries.length === 0) {
      res.status(400).json({ error: 'At least one answered question is required.' });
      return;
    }

    const summaryBlock = entries
      .map(
        (e, i) =>
          `Q${i + 1}: ${e.question}\nA${i + 1}: ${e.answer.slice(0, 800)}\nScore: ${e.averageScore}/10\nNotes: ${e.feedbackSummary}`
      )
      .join('\n\n');

    const systemInstruction = [
      'You are an interview coach producing a concise final report for a college student or fresher.',
      `Interview type: ${type.replace('_', ' ')}. Target role: ${targetRole}. Difficulty: ${difficulty}.`,
      'Base every strength, weakness, and improvement step strictly on the provided answers and scores. Do NOT claim to measure exact pronunciation or confidence.',
    ].join(' ');

    try {
      const interaction = await ai.interactions.create({
        model: DEFAULT_GEMINI_MODEL,
        input: `Create a final mock interview report based on these responses:\n\n${summaryBlock}`,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              overallSummary: { type: 'string' },
              strengths: { type: 'array', items: { type: 'string' } },
              weaknesses: { type: 'array', items: { type: 'string' } },
              improvementPlan: { type: 'array', items: { type: 'string' } },
            },
            required: ['overallSummary', 'strengths', 'weaknesses', 'improvementPlan'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini returned an empty report. Please retry.' });
        return;
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        console.error('[api/ai/interview/report] Invalid JSON:', rawText);
        res.status(502).json({ error: 'Unexpected report format from Gemini. Please retry.' });
        return;
      }
      res.json(parsed);
    } catch (error: unknown) {
      const mapped = mapGeminiError(error);
      console.error('[api/ai/interview/report] Gemini request failed:', mapped.status, error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/ai/technical/prompt', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      topic?: unknown;
      difficulty?: unknown;
      excludeTitle?: unknown;
    };

    const topic = typeof body.topic === 'string' ? body.topic : '';
    const difficulty = typeof body.difficulty === 'string' ? body.difficulty : '';
    const excludeTitle =
      typeof body.excludeTitle === 'string' ? body.excludeTitle.trim().slice(0, 120) : '';

    if (!VALID_TECHNICAL_TOPICS.has(topic)) {
      res.status(400).json({ error: 'Invalid technical topic.' });
      return;
    }
    if (!VALID_DIFFICULTIES.has(difficulty)) {
      res.status(400).json({ error: 'Invalid difficulty level.' });
      return;
    }

    const systemInstruction = [
      'You are a technical communication coach preparing college students and freshers to explain computer science concepts clearly in English.',
      `Topic scope: ${TECHNICAL_TOPIC_DESCRIPTIONS[topic]}.`,
      `Difficulty: ${difficulty}.`,
      'Generate ONE clear, focused speaking prompt asking the student to explain a single core concept (or, for personal_projects, a structured aspect of a project they built) in 60–90 seconds as if speaking to an interviewer.',
      'Include a concise conceptTitle (2–6 words) and 2–4 brief hintKeywords representing important talking points (not full sentences).',
      excludeTitle ? `Avoid repeating this previous concept: "${excludeTitle}".` : '',
    ]
      .filter(Boolean)
      .join(' ');

    try {
      const interaction = await ai.interactions.create({
        model: DEFAULT_GEMINI_MODEL,
        input: `Create a ${difficulty} technical speaking prompt on ${topic.replace('_', ' ')}.`,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              conceptTitle: { type: 'string' },
              prompt: { type: 'string' },
              hintKeywords: { type: 'array', items: { type: 'string' } },
            },
            required: ['conceptTitle', 'prompt', 'hintKeywords'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini returned an empty prompt. Please retry.' });
        return;
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        console.error('[api/ai/technical/prompt] Invalid JSON:', rawText);
        res.status(502).json({ error: 'Unexpected prompt format from Gemini. Please retry.' });
        return;
      }
      res.json(parsed);
    } catch (error: unknown) {
      const mapped = mapGeminiError(error);
      console.error('[api/ai/technical/prompt] Gemini request failed:', mapped.status, error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/ai/technical/evaluate', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      topic?: unknown;
      difficulty?: unknown;
      prompt?: unknown;
      explanation?: unknown;
    };

    const topic = typeof body.topic === 'string' ? body.topic : '';
    const difficulty = typeof body.difficulty === 'string' ? body.difficulty : '';
    const promptText =
      typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 1000) : '';
    const explanation =
      typeof body.explanation === 'string' ? body.explanation.trim().slice(0, 4000) : '';

    if (!VALID_TECHNICAL_TOPICS.has(topic)) {
      res.status(400).json({ error: 'Invalid technical topic.' });
      return;
    }
    if (!VALID_DIFFICULTIES.has(difficulty)) {
      res.status(400).json({ error: 'Invalid difficulty level.' });
      return;
    }
    if (!promptText || !explanation) {
      res.status(400).json({
        error: 'Please provide both a speaking prompt and your explanation before evaluating.',
      });
      return;
    }

    const systemInstruction = [
      'You are an encouraging senior engineer and English communication coach evaluating a college student or fresher explaining a technical concept.',
      `Topic: ${TECHNICAL_TOPIC_DESCRIPTIONS[topic]}. Difficulty: ${difficulty}.`,
      'Evaluate BOTH:',
      '1) technicalCorrectnessScore (integer 1-10) and technicalFeedback (specific accuracy feedback, pointing out any misconceptions).',
      '2) communicationScore (integer 1-10) and communicationFeedback (clarity, structure, pacing/flow in text, and technical phrasing).',
      'Never claim to accurately measure pronunciation or speaker confidence from a transcript.',
      'List 1–5 concrete missingKeyPoints that a strong interview-ready explanation should include (or empty array if comprehensive).',
      'Provide a grammar/vocabulary correction object for the single most helpful sentence improvement (or null if no improvement needed), with originalSentence, correctedSentence, explanation, betterVocabulary (2-4 terms), improvedSentence, and mistakeCategory (e.g., Verb tense, Articles, Prepositions, Clarity, Word choice, or None).',
      'Include 2–3 brief actionable recommendations.',
    ].join(' ');

    try {
      const interaction = await ai.interactions.create({
        model: DEFAULT_GEMINI_MODEL,
        input: `Prompt:\n${promptText}\n\nStudent explanation:\n${explanation}`,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              technicalCorrectnessScore: { type: 'integer', minimum: 1, maximum: 10 },
              technicalFeedback: { type: 'string' },
              communicationScore: { type: 'integer', minimum: 1, maximum: 10 },
              communicationFeedback: { type: 'string' },
              missingKeyPoints: { type: 'array', items: { type: 'string' } },
              recommendations: { type: 'array', items: { type: 'string' } },
              correction: {
                type: 'object',
                nullable: true,
                properties: {
                  originalSentence: { type: 'string' },
                  correctedSentence: { type: 'string' },
                  explanation: { type: 'string' },
                  betterVocabulary: { type: 'array', items: { type: 'string' } },
                  improvedSentence: { type: 'string' },
                  mistakeCategory: { type: 'string' },
                },
                required: [
                  'originalSentence',
                  'correctedSentence',
                  'explanation',
                  'betterVocabulary',
                  'improvedSentence',
                  'mistakeCategory',
                ],
              },
            },
            required: [
              'technicalCorrectnessScore',
              'technicalFeedback',
              'communicationScore',
              'communicationFeedback',
              'missingKeyPoints',
              'recommendations',
            ],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini returned an empty evaluation. Please retry.' });
        return;
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        console.error('[api/ai/technical/evaluate] Invalid JSON:', rawText);
        res.status(502).json({ error: 'Unexpected evaluation format from Gemini. Please retry.' });
        return;
      }
      res.json(parsed);
    } catch (error: unknown) {
      const mapped = mapGeminiError(error);
      console.error('[api/ai/technical/evaluate] Gemini request failed:', mapped.status, error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EnglishMaster AI server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err: unknown) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
