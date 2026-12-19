import { MessageSquare } from 'lucide-react';
import { ModuleReadyPlaceholder } from '../components/ModuleReadyPlaceholder';

export function ConversationPage() {
  return (
    <ModuleReadyPlaceholder
      icon={MessageSquare}
      title="AI Daily Conversation Partner"
      description="This module will let you speak or type in context across daily life, travel, college, and workplace scenarios, hear Gemini replies spoken aloud, and inspect sentence-by-sentence grammar improvements."
      plannedItems={[
        'Microphone input with live editable transcript and typed fallback',
        'Topic selector (daily life, travel, college, workplace)',
        'Beginner, intermediate, and advanced vocabulary & speed control',
        'Per-message grammar correction and saved conversation history',
      ]}
      secondaryNote="All AI calls will run through src/services/ai.ts backed by the Express /api/ai/* proxy using the configured Gemini model."
    />
  );
}
