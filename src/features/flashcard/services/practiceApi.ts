import { api } from '../../../core/api/api';
import type { ApiResponse } from '../types/flashcard.types';
import type {
  PracticeCheckResult,
  PracticeFeedback,
  PracticeSentencesResponse,
} from '../types/practice.types';

export const practiceApi = api.injectEndpoints({
  endpoints: (builder) => ({
    // Cached on the server per card; one LLM call per batch at most.
    getPracticeSentences: builder.mutation<
      PracticeSentencesResponse,
      { flashcardIds: string[] }
    >({
      query: (body) => ({
        url: '/flashcards/practice/sentences',
        method: 'POST',
        data: body,
      }),
      transformResponse: (response: ApiResponse<PracticeSentencesResponse>) =>
        response.data,
    }),
    // Deterministic grading, no LLM.
    checkPracticeAnswer: builder.mutation<
      PracticeCheckResult,
      { itemId: string; answer: string; revealedTarget: boolean }
    >({
      query: (body) => ({
        url: '/flashcards/practice/check',
        method: 'POST',
        data: body,
      }),
      transformResponse: (response: ApiResponse<PracticeCheckResult>) =>
        response.data,
    }),
    // Optional, user-triggered AI feedback.
    getPracticeFeedback: builder.mutation<
      PracticeFeedback,
      { itemId: string; answer: string }
    >({
      query: (body) => ({
        url: '/flashcards/practice/feedback',
        method: 'POST',
        data: body,
      }),
      transformResponse: (response: ApiResponse<PracticeFeedback>) =>
        response.data,
    }),
  }),
});

export const {
  useGetPracticeSentencesMutation,
  useCheckPracticeAnswerMutation,
  useGetPracticeFeedbackMutation,
} = practiceApi;
