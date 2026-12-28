import { parseLocalDate } from "@/lib/format";
import type { EnvelopeGoal } from "@/lib/types";

export interface GoalProgress {
  /** Whole percent, 0 to 100. Rounded down, so that 100 means it's really there. */
  percent: number;
  reached: boolean;
  /** What to save each month to make it in time. Only while there's a date ahead and something missing. */
  monthly?: number;
  /** The date has passed and the money isn't there. */
  missed: boolean;
}

export function goalProgress(
  available: number,
  goal: EnvelopeGoal,
  today: Date = new Date(),
): GoalProgress {
  const missingCents = Math.round((goal.amount - available) * 100);
  const reached = missingCents <= 0;
  const percent = reached ? 100 : Math.floor((available / goal.amount) * 100);
  if (reached || !goal.date) return { percent, reached, missed: false };

  const goalDate = parseLocalDate(goal.date);
  const startOfToday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );
  if (goalDate < startOfToday) return { percent, reached, missed: true };

  // Counted from month to month, since that's how people save. A goal for
  // this same month still leaves one deposit to make.
  const months = Math.max(
    (goalDate.getFullYear() - today.getFullYear()) * 12 +
      goalDate.getMonth() -
      today.getMonth(),
    1,
  );
  // Rounded up: a cent less every month would fall short.
  const monthly = Math.ceil(missingCents / months) / 100;
  return { percent, reached, missed: false, monthly };
}
