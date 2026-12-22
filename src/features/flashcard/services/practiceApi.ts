import { api } from '../../../core/api/api';
import type { ApiResponse } from '../types/flashcard.types';
import type {
  DiscoveredPracticeItem,
  DiscoverRequest,
  PracticeCheckResult,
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
    // "AI picks": new words (not flashcards) with one exercise each.
    discoverPractice: builder.mutation<
      { items: DiscoveredPracticeItem[] },
      DiscoverRequest
    >({
      query: (body) => ({
        url: '/flashcards/practice/discover',
        method: 'POST',
        data: body,
      }),
      transformResponse: (
        response: ApiResponse<{ items: DiscoveredPracticeItem[] }>
      ) => response.data,
    }),
    // Graded by the AI (a few seconds), which also explains the mistakes.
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
  }),
});

export const {
  useGetPracticeSentencesMutation,
  useCheckPracticeAnswerMutation,
  useDiscoverPracticeMutation,
} = practiceApi;
