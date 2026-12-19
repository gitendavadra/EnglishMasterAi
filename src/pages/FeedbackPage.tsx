import { FileCheck2 } from 'lucide-react';
import { ModuleReadyPlaceholder } from '../components/ModuleReadyPlaceholder';

export function FeedbackPage() {
  return (
    <ModuleReadyPlaceholder
      icon={FileCheck2}
      title="Communication Feedback"
      description="After every conversation, mock interview, and technical explanation, this screen will collect your sentence corrections, stronger vocabulary suggestions, and personalized recommendations."
      plannedItems={[
        'Original vs. corrected sentence comparison with short explanations',
        'Better vocabulary options and upgraded sentence examples',
        'Personalized next-step recommendations tied to your history',
        'Approximate clarity hints labeled clearly as recognition-based',
      ]}
      secondaryNote="Note: Browser SpeechRecognition returns a transcript only, so clarity hints are approximate and never claim to measure exact pronunciation or confidence."
    />
  );
}
