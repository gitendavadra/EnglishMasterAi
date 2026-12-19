import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Briefcase,
  Code2,
  FileCheck2,
  MessageSquare,
  Mic,
} from 'lucide-react';
import { PublicHeader } from '../components/PublicHeader';
import { ThemeToggle } from '../components/ThemeToggle';

const HERO_IMAGE = '/src/assets/images/hero_english_studio_1797697030914.jpg';
const DESK_IMAGE = '/src/assets/images/interview_prep_desk_1797697032524.jpg';

const HOW_IT_WORKS = [
  {
    step: '01. Speak or type freely',
    detail:
      'Use browser speech recognition to draft your answer aloud, edit the transcript before sending, or type when you are in a quiet room.',
  },
  {
    step: '02. Get structured feedback',
    detail:
      'Review original vs. corrected sentences, concise grammar notes, stronger vocabulary options, and structured interview rubrics.',
  },
  {
    step: '03. Track steady progress',
    detail:
      'Keep a private record of practice sessions, weekly speaking minutes, technical topics covered, and recurring grammar patterns.',
  },
] as const;

const FAQ_ITEMS = [
  {
    question: 'Do I need a microphone to practice?',
    answer:
      'No. Every speaking screen supports browser SpeechRecognition with an editable live transcript and a full typed-input fallback whenever a microphone or browser API is unavailable.',
  },
  {
    question: 'How does the feedback measure pronunciation?',
    answer:
      'It does not claim to measure exact pronunciation or confidence scores. Because browsers provide a text transcript rather than raw phonetic scoring, EnglishMaster AI shows approximate clarity hints based on how well speech was recognized.',
  },
  {
    question: 'Where are my account and practice records stored?',
    answer:
      'This starter workspace uses local demo auth with Web Crypto PBKDF2 password hashing and stores records in your browser via a modular storage service. It is designed for local demo use and is not production-secure.',
  },
  {
    question: 'Can I switch between light and dark themes?',
    answer:
      'Yes. You can toggle between light, dark, and system themes from the footer, auth pages, workspace header, or Profile & Settings.',
  },
] as const;

export function LandingPage() {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [deskImgFailed, setDeskImgFailed] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      <PublicHeader />

      <main className="flex-1">
        {/* Hero Split */}
        <section className="mx-auto max-w-6xl px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-stretch">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-sm font-medium text-blue-700 dark:text-blue-400">
                For college students and freshers
              </p>
              <h1
                className="mt-3 font-display font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-[1.12]"
                style={{
                  fontSize: 'clamp(2.1rem, 3.4vw, 3.1rem)',
                  textWrap: 'balance',
                }}
              >
                Speak English clearly in every interview and classroom
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-400">
                Practice everyday conversations, structured mock interviews, and
                technical explanations with your microphone or keyboard—and
                review clear grammar and vocabulary notes after every turn.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  to="/register"
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-blue-700 px-6 text-sm font-medium text-white hover:bg-blue-800 transition-colors dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap"
                >
                  Create Free Account
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex h-11 items-center justify-center px-3 text-sm font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white underline underline-offset-4 transition-colors whitespace-nowrap"
                >
                  Sign in
                </Link>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span>Speech &amp; typed input</span>
                <span aria-hidden="true">·</span>
                <span>Browser text-to-speech</span>
                <span aria-hidden="true">·</span>
                <span>Demo auth (local storage)</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              {!heroImgFailed ? (
                <div className="h-full overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-800 aspect-[16/11] lg:aspect-auto lg:min-h-[340px] lg:max-h-[420px]">
                  <img
                    src={HERO_IMAGE}
                    alt="College student wearing headphones speaking into a desk microphone during an English practice session"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="h-full w-full object-cover object-top"
                  />
                </div>
              ) : (
                <div className="flex h-full min-h-[280px] flex-col items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-slate-100 to-blue-50 dark:from-slate-900 dark:to-slate-800 p-8 text-center">
                  <Mic
                    className="h-10 w-10 text-blue-700 dark:text-blue-400"
                    aria-hidden="true"
                  />
                  <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-200">
                    EnglishMaster AI Speaking Studio
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Flat 4-column summary strip below hero */}
          <div className="mt-14 grid grid-cols-2 gap-6 border-t border-slate-200 dark:border-slate-800 pt-8 md:grid-cols-4">
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                4 Topics
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Daily life, travel, college, workplace
              </p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                5 Formats
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                HR, technical, internship, fresher, project
              </p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                10 Subjects
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Python, Java, SQL, DBMS, React &amp; more
              </p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                3 Levels
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Beginner, intermediate, advanced pace
              </p>
            </div>
          </div>
        </section>

        {/* Capabilities Bento */}
        <section
          id="features"
          className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 py-16 lg:py-24"
        >
          <div className="mx-auto max-w-6xl px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Built around the conversations freshers actually face
              </h2>
              <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
                One workspace connects daily speaking fluency, campus interview
                readiness, and clear technical explanations.
              </p>
            </div>

            <div
              id="practice-modes"
              className="mt-10 grid gap-6 md:grid-cols-3"
            >
              <article className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-6 sm:p-8">
                <div className="flex items-center gap-3 text-blue-700 dark:text-blue-400">
                  <MessageSquare className="h-5 w-5" aria-hidden="true" />
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    01. Daily Conversation Partner
                  </span>
                </div>
                <h3 className="mt-4 font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                  Natural dialogue with sentence-level corrections
                </h3>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Choose a topic and difficulty level. Speak or type each turn,
                  hear replies read aloud with selectable voices, and review
                  corrected phrasing alongside stronger vocabulary.
                </p>
              </article>

              <article className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-6 sm:p-8">
                <div className="flex items-center gap-3 text-blue-700 dark:text-blue-400">
                  <Briefcase className="h-5 w-5" aria-hidden="true" />
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    02. Mock Interviews
                  </span>
                </div>
                <h3 className="mt-4 font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                  One question at a time
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Practice HR, technical, internship, fresher, and project
                  rounds with structured rubrics covering grammar, relevance,
                  clarity, and answer structure.
                </p>
              </article>

              <article className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-6 sm:p-8">
                <div className="flex items-center gap-3 text-blue-700 dark:text-blue-400">
                  <Code2 className="h-5 w-5" aria-hidden="true" />
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    03. Technical Speaking
                  </span>
                </div>
                <h3 className="mt-4 font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                  Explain core CS concepts aloud
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Walk through Python, Java, SQL, DBMS, React, or your own
                  projects. Evaluate both technical accuracy and English
                  communication together.
                </p>
              </article>

              <article className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-6 sm:p-8">
                <div className="flex items-center gap-3 text-blue-700 dark:text-blue-400">
                  <FileCheck2 className="h-5 w-5" aria-hidden="true" />
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    04. Honest Communication Feedback
                  </span>
                </div>
                <h3 className="mt-4 font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                  Clear transcripts without fake pronunciation scores
                </h3>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Every session produces original and corrected sentences, short
                  grammar explanations, better word choices, and approximate
                  clarity hints based only on speech recognition output.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="mx-auto max-w-6xl px-6 py-16 lg:py-24">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5">
              {!deskImgFailed ? (
                <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-800">
                  <img
                    src={DESK_IMAGE}
                    alt="Minimalist laptop, condenser microphone, and notebook prepared for an online mock interview"
                    referrerPolicy="no-referrer"
                    onError={() => setDeskImgFailed(true)}
                    className="aspect-[4/3] w-full object-cover"
                  />
                </div>
              ) : (
                <div className="flex aspect-[4/3] items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400">
                  <Briefcase className="h-10 w-10" aria-hidden="true" />
                </div>
              )}
            </div>

            <div className="lg:col-span-7">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                A simple loop you can repeat every day
              </h2>
              <div className="mt-8 divide-y divide-slate-200 dark:divide-slate-800">
                {HOW_IT_WORKS.map((item) => (
                  <div key={item.step} className="py-5 first:pt-0 last:pb-0">
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                      {item.step}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      {item.detail}
                    </p>
                  </div>
                ))}
              </div>
              <div className="mt-8">
                <Link
                  to="/register"
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 text-sm font-medium text-white hover:bg-blue-800 transition-colors dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap"
                >
                  Start Practicing
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section
          id="faq"
          className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 py-16 lg:py-24"
        >
          <div className="mx-auto max-w-3xl px-6">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Frequently asked questions
            </h2>
            <div className="mt-8 divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
              {FAQ_ITEMS.map((item) => (
                <details key={item.question} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-medium text-slate-900 dark:text-slate-100">
                    <span>{item.question}</span>
                    <span
                      aria-hidden="true"
                      className="text-slate-400 transition-transform group-open:rotate-45 text-xl leading-none"
                    >
                      +
                    </span>
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {item.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120] py-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              EnglishMaster AI
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Local demo authentication — not production-secure.
            </p>
          </div>
          <div className="flex items-center gap-5 text-sm text-slate-600 dark:text-slate-400">
            <Link to="/login" className="hover:text-slate-900 dark:hover:text-white">
              Sign in
            </Link>
            <Link
              to="/register"
              className="hover:text-slate-900 dark:hover:text-white"
            >
              Register
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </footer>
    </div>
  );
}
