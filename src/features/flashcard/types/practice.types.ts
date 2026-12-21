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
  /** May be empty (library examples carry no glosses). */
  chunks: PracticeChunk[];
  targetHint: { firstLetter: string; length: number; words: number };
}

export interface PracticeSentencesResponse {
  items: PracticeItem[];
  /** Card ids the server could not prepare an exercise for. */
  unavailable: string[];
}

export type PracticeVerdict = 'correct' | 'almost' | 'incorrect';
export type TargetMatch = 'exact' | 'inflected' | 'typo' | 'none';

export interface PracticeCheckResult {
  verdict: PracticeVerdict;
  score: number;
  targetMatch: TargetMatch;
  matchedForm?: string;
  bestReference: string;
  references: string[];
  missingWords: string[];
  answerTokenCount: number;
  suggestedResult: 'remember' | 'forgot';
}

export interface PracticeFeedback {
  feedback: string;
  corrected: string;
}

/** How often the translate exercise is mixed into a study session. */
export type PracticeMode = 'off' | 'new' | 'all';
