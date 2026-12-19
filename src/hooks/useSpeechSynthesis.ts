import { useCallback, useEffect, useState } from 'react';

export interface VoiceOption {
  voiceURI: string;
  name: string;
  lang: string;
  default: boolean;
}

export function useSpeechSynthesis() {
  const supported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function';

  const [voices, setVoices] = useState<VoiceOption[]>([]);
  const [speaking, setSpeaking] = useState(false);

  const loadVoices = useCallback(() => {
    if (!supported) return;
    const available = window.speechSynthesis.getVoices();
    const mapped: VoiceOption[] = available
      .filter((voice) => voice.lang.toLowerCase().startsWith('en'))
      .map((voice) => ({
        voiceURI: voice.voiceURI,
        name: voice.name,
        lang: voice.lang,
        default: voice.default,
      }));
    const list =
      mapped.length > 0
        ? mapped
        : available.map((voice) => ({
            voiceURI: voice.voiceURI,
            name: voice.name,
            lang: voice.lang,
            default: voice.default,
          }));
    setVoices(list);
  }, [supported]);

  useEffect(() => {
    if (!supported) return;
    loadVoices();
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
      window.speechSynthesis.cancel();
    };
  }, [supported, loadVoices]);

  const stop = useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [supported]);

  const speak = useCallback(
    (
      text: string,
      options?: { voiceURI?: string | null; rate?: number; muted?: boolean }
    ) => {
      if (!supported || options?.muted || !text.trim()) return;
      window.speechSynthesis.cancel();
      const utterance = new window.SpeechSynthesisUtterance(text);
      utterance.rate = options?.rate ?? 1.0;

      if (options?.voiceURI) {
        const match = window.speechSynthesis
          .getVoices()
          .find((v) => v.voiceURI === options.voiceURI);
        if (match) {
          utterance.voice = match;
        }
      }

      utterance.onstart = () => setSpeaking(true);
      utterance.onend = () => setSpeaking(false);
      utterance.onerror = () => setSpeaking(false);

      window.speechSynthesis.speak(utterance);
    },
    [supported]
  );

  return { supported, voices, speaking, speak, stop };
}
