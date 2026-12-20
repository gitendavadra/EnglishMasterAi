import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

interface WindowWithSpeechRecognition extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as WindowWithSpeechRecognition;
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function formatSpeechError(errorCode: string): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission was denied. Allow microphone access in your browser settings or type your answer below.';
    case 'no-speech':
      return 'No speech was detected. Try speaking closer to the microphone or type your message.';
    case 'audio-capture':
      return 'No microphone was found on this device. You can type your message instead.';
    case 'network':
      return 'Speech recognition hit a network issue. Please try again or type your message.';
    case 'aborted':
      return '';
    default:
      return 'Speech recognition stopped unexpectedly. Please try again or use typed input.';
  }
}

export interface SpeechRecognitionState {
  supported: boolean;
  listening: boolean;
  interimTranscript: string;
  averageConfidence: number | null;
  error: string | null;
  start: (onFinalChunk: (text: string, confidence: number | null) => void) => void;
  stop: () => void;
  clearError: () => void;
  resetConfidence: () => void;
}

export function useSpeechRecognition(): SpeechRecognitionState {
  const supported = getSpeechRecognitionCtor() !== null;
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const confidencesRef = useRef<number[]>([]);

  const [listening, setListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [averageConfidence, setAverageConfidence] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const stop = useCallback(() => {
    const active = recognitionRef.current;
    if (active) {
      try {
        active.stop();
      } catch {
        // Ignore if recognition already ended
      }
    }
    setListening(false);
    setInterimTranscript('');
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const resetConfidence = useCallback(() => {
    confidencesRef.current = [];
    setAverageConfidence(null);
  }, []);

  const start = useCallback(
    (onFinalChunk: (text: string, confidence: number | null) => void) => {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setError(
          'Speech recognition is not supported in this browser. Please type your message instead.'
        );
        return;
      }

      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore stale instance cleanup
        }
      }

      setError(null);
      setInterimTranscript('');

      const instance = new Ctor();
      instance.continuous = true;
      instance.interimResults = true;
      instance.lang = 'en-US';

      instance.onstart = () => {
        setListening(true);
      };

      instance.onresult = (event: SpeechRecognitionEventLike) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const best = result[0];
          if (!best) continue;
          if (result.isFinal) {
            const text = best.transcript.trim();
            if (text) {
              if (Number.isFinite(best.confidence) && best.confidence > 0) {
                confidencesRef.current.push(best.confidence);
                const sum = confidencesRef.current.reduce((acc, v) => acc + v, 0);
                setAverageConfidence(sum / confidencesRef.current.length);
              }
              const avg =
                confidencesRef.current.length > 0
                  ? confidencesRef.current.reduce((acc, v) => acc + v, 0) /
                    confidencesRef.current.length
                  : null;
              onFinalChunk(text, avg);
            }
          } else {
            interim += best.transcript;
          }
        }
        setInterimTranscript(interim.trim());
      };

      instance.onerror = (event: SpeechRecognitionErrorEventLike) => {
        const message = formatSpeechError(event.error);
        if (message) {
          setError(message);
        }
        setListening(false);
        setInterimTranscript('');
      };

      instance.onend = () => {
        setListening(false);
        setInterimTranscript('');
      };

      recognitionRef.current = instance;
      try {
        instance.start();
      } catch (err) {
        setListening(false);
        setError(
          err instanceof Error
            ? `Could not start microphone: ${err.message}`
            : 'Could not start microphone. Try again or type your message.'
        );
      }
    },
    []
  );

  useEffect(() => {
    return () => {
      const active = recognitionRef.current;
      if (active) {
        try {
          active.abort();
        } catch {
          // Ignore unmount abort errors
        }
      }
    };
  }, []);

  return {
    supported,
    listening,
    interimTranscript,
    averageConfidence,
    error,
    start,
    stop,
    clearError,
    resetConfidence,
  };
}
