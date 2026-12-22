/** One Vietnamese chunk of a practice sentence with its English gloss. */
export interface PracticeChunk {
  vi: string;
  en: string;
  /** The chunk that expresses the word being learned. */
  isTarget: boolean;
}

export interface PracticeItem {
  itemId: string;
  flashcardId: string;
  /** Vietnamese sentence the learner translates into English. */
  vi: string;
  /** May be empty when the model's chunks did not reproduce the sentence. */
  chunks: PracticeChunk[];
  targetHint: { firstLetter: string; length: number; words: number };
}

/** A word the AI suggested (not a flashcard yet) with its exercise. */
export interface DiscoveredPracticeItem extends PracticeItem {
  word: { front: string; meaning: string; phonetic: string };
}

export type DiscoverLevel = 'easy' | 'medium' | 'hard';

export interface DiscoverRequest {
  topic?: string;
  level: DiscoverLevel;
  count: number;
}

export interface PracticeSentencesResponse {
  items: PracticeItem[];
  /** Card ids the server could not prepare an exercise for. */
  unavailable: string[];
}

export type PracticeVerdict = 'correct' | 'almost' | 'incorrect';

/** One concrete problem the AI found in the learner's sentence. */
export interface PracticeMistake {
  /** grammar | word_choice | spelling | missing | naturalness | other */
  type: string;
  /** Exact words from the learner's answer ('' when something is missing). */
  wrong: string;
  correct: string;
  /** Vietnamese explanation of why. */
  explanation: string;
}

/** The AI's grading of the learner's sentence. */
export interface PracticeCheckResult {
  verdict: PracticeVerdict;
  /** Did the learner's English contain the target word? */
  usedTarget: boolean;
  /** 0-100. */
  score: number;
  /** Vietnamese summary from the AI. */
  feedback: string;
  /** What the learner got right (Vietnamese). */
  strengths: string[];
  /** What to fix, most important first. */
  mistakes: PracticeMistake[];
  /** One improved English sentence containing the word. */
  corrected: string;
  /** An example translation of the Vietnamese sentence. */
  modelAnswer: string;
  suggestedResult: 'remember' | 'forgot';
}

/** How often the translate exercise is mixed into a study session. */
export type PracticeMode = 'off' | 'new' | 'all';
