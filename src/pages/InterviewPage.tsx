import { Briefcase } from 'lucide-react';
import { ModuleReadyPlaceholder } from '../components/ModuleReadyPlaceholder';

export function InterviewPage() {
  return (
    <ModuleReadyPlaceholder
      icon={Briefcase}
      title="AI Mock Interview Simulator"
      description="This module will run structured one-question-at-a-time mock interviews across HR, Technical, Internship, Fresher, and Project Explanation tracks with validated structured JSON evaluations."
      plannedItems={[
        'One question at a time with follow-ups and progress tracker',
        'Speech or typed answer submission with editable transcript',
        'Scored rubric: grammar, vocabulary, relevance, clarity, structure (1–10)',
        'Final report with strengths, weaknesses, and improvement plan',
      ]}
      secondaryNote="Evaluations will use Gemini structured JSON output (response_format schema) validated before display and persistence."
    />
  );
}
