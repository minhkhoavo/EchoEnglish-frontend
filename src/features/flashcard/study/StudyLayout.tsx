import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Scrolling content region of a study step. */
export function StudyBody({
  children,
  className,
  center,
}: {
  children: ReactNode;
  className?: string;
  /** Centre vertically; `my-auto` keeps tall content scrollable. */
  center?: boolean;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
      <div
        className={cn(
          'mx-auto flex w-full max-w-xl flex-col',
          center && 'my-auto',
          className
        )}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * Bottom action bar. It stays above the home indicator on notched phones
 * (safe-area inset) and keeps thumb-sized targets.
 */
export function StudyFooter({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className="shrink-0 border-t bg-background/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur sm:px-6">
      <div className={cn('mx-auto w-full max-w-xl', className)}>{children}</div>
    </div>
  );
}
