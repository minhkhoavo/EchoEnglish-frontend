import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BookOpen, Zap, BarChart3 } from 'lucide-react';
import FlashcardBoard from '@/features/flashcard/components/FlashcardBoard';
import ReviewPage from './ReviewPage';
import FlashcardStatistics from '@/features/flashcard/components/FlashcardStatistics';

export default function FlashcardsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState('flashcards');

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab && ['flashcards', 'review', 'statistics'].includes(tab)) {
      setActiveTab(tab);
    }
  }, [searchParams]);

  const handleTabChange = (value: string) => {
    setActiveTab(value);
    setSearchParams({ tab: value });
  };

  return (
    <div
      // The app shell already reserves the header; `dvh` tracks the mobile
      // browser toolbar so nothing is clipped behind it. The container's side
      // padding is cancelled so the page can use the full phone width.
      className="-mx-8 flex min-h-[calc(100dvh-4rem)] flex-col lg:h-[calc(100dvh-4rem)] bg-slate-50 dark:bg-slate-900 sm:mx-0"
      data-ai-id="flashcards-page"
      data-ai-label="Flashcards page"
    >
      <Tabs
        value={activeTab}
        onValueChange={handleTabChange}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="sticky top-0 z-10 border-b bg-gradient-to-b from-white to-slate-50 px-3 pb-3 pt-3 dark:from-slate-800 dark:to-slate-900 sm:px-6 sm:pb-4 sm:pt-6">
          <TabsList
            className="mx-auto grid h-12 w-full max-w-2xl grid-cols-3 bg-slate-100 p-1 dark:bg-slate-800"
            data-ai-id="flashcards-tabs"
            data-ai-label="Flashcards page tabs"
          >
            <TabsTrigger
              value="flashcards"
              data-ai-id="flashcards-tab-cards"
              data-ai-label="Open My Flashcards tab"
              data-ai-role="navigation"
              className="gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-700 data-[state=active]:shadow-sm transition-all"
            >
              <BookOpen className="h-4 w-4" />
              <span className="font-medium max-sm:sr-only">My Flashcards</span>
            </TabsTrigger>
            <TabsTrigger
              value="review"
              data-ai-id="flashcards-tab-review"
              data-ai-label="Open Review tab"
              data-ai-role="navigation"
              className="gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-700 data-[state=active]:shadow-sm transition-all"
            >
              <Zap className="h-4 w-4" />
              <span className="font-medium max-sm:sr-only">Review</span>
            </TabsTrigger>
            <TabsTrigger
              value="statistics"
              data-ai-id="flashcards-tab-statistics"
              data-ai-label="Open Statistics tab"
              data-ai-role="navigation"
              className="gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-700 data-[state=active]:shadow-sm transition-all"
            >
              <BarChart3 className="h-4 w-4" />
              <span className="font-medium max-sm:sr-only">Statistics</span>
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent
          value="flashcards"
          className="m-0 flex-1 overflow-hidden data-[state=active]:flex"
        >
          <FlashcardBoard />
        </TabsContent>

        <TabsContent value="review" className="m-0 flex-1 lg:overflow-auto">
          <ReviewPage />
        </TabsContent>

        <TabsContent value="statistics" className="m-0 flex-1 lg:overflow-auto">
          <FlashcardStatistics />
        </TabsContent>
      </Tabs>
    </div>
  );
}
