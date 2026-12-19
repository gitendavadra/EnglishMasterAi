import { Code2 } from 'lucide-react';
import { ModuleReadyPlaceholder } from '../components/ModuleReadyPlaceholder';

export function TechnicalSpeakingPage() {
  return (
    <ModuleReadyPlaceholder
      icon={Code2}
      title="Technical Speaking Practice"
      description="This module will help you practice explaining core computer science concepts and personal projects aloud, evaluating both technical correctness and English communication clarity."
      plannedItems={[
        '10 topics: Python, Java, C, SQL, DBMS, DSA, AI/ML, React, Dev, Projects',
        'Spoken transcript or typed explanation workspace',
        'Dual evaluation for technical accuracy and English communication',
        'Checklist of missing key points to cover in your next attempt',
      ]}
    />
  );
}
