import type { ReviewGrade } from '../types/ai.types';

interface Sm2State {
  ease: number;
  intervalDays: number;
  reps: number;
  lapses: number;
}

export interface Sm2Result extends Sm2State {
  dueAt: Date;
}

const GRADE_QUALITY: Record<ReviewGrade, number> = { again: 2, hard: 3, good: 4, easy: 5 };
const MIN_EASE = 1.3;
const AGAIN_RETRY_MINUTES = 10;

/**
 * SM-2 spaced repetition (docs/07-ai-architecture.md §4).
 * "Again" resets the streak and re-queues in 10 minutes; passing grades grow
 * the interval 1d → 6d → interval×ease, with ease drifting per quality.
 */
export function sm2Next(card: Sm2State, grade: ReviewGrade, now: Date = new Date()): Sm2Result {
  const quality = GRADE_QUALITY[grade];

  if (quality < 3) {
    return {
      ease: Math.max(MIN_EASE, card.ease - 0.2),
      intervalDays: 0,
      reps: 0,
      lapses: card.lapses + 1,
      dueAt: new Date(now.getTime() + AGAIN_RETRY_MINUTES * 60_000),
    };
  }

  const ease = Math.max(
    MIN_EASE,
    card.ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)),
  );
  const reps = card.reps + 1;
  const intervalDays =
    reps === 1 ? 1 : reps === 2 ? 6 : Math.max(1, Math.round(card.intervalDays * ease));

  return {
    ease,
    intervalDays,
    reps,
    lapses: card.lapses,
    dueAt: new Date(now.getTime() + intervalDays * 86_400_000),
  };
}
