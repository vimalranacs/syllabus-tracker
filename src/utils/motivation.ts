/**
 * Gentle motivation for the dashboard and login screens.
 * Pure data + date-based selection — no network, no randomness on render.
 */

export interface MotivationQuote {
  text: string;
  author: string;
}

export const QUOTES: MotivationQuote[] = [
  { text: 'Small steps every day become big change over time.', author: 'A gentle reminder' },
  { text: 'Focus is a muscle. Every honest session makes it stronger.', author: 'A gentle reminder' },
  { text: 'You do not need a perfect day. You need one good hour, repeated.', author: 'A gentle reminder' },
  { text: 'Revision is where preparation becomes confidence.', author: 'A gentle reminder' },
  { text: 'Be patient with yourself. Learning takes root quietly, then grows.', author: 'A gentle reminder' },
  { text: 'One topic finished today is better than ten planned tomorrow.', author: 'A gentle reminder' },
  { text: 'Rest is also part of preparation. Protect your sleep.', author: 'A gentle reminder' },
  { text: 'Mock tests show you where you stand — without judgement.', author: 'A gentle reminder' },
  { text: 'Consistency beats intensity. Show up, even for twenty minutes.', author: 'A gentle reminder' },
  { text: 'Your future self is watching today’s choices. Make them kind ones.', author: 'A gentle reminder' },
  { text: 'Difficult chapters become familiar chapters with repetition.', author: 'A gentle reminder' },
  { text: 'Progress is quiet. Keep going; it is adding up.', author: 'A gentle reminder' },
  { text: 'Plan the day, then let the plan carry you.', author: 'A gentle reminder' },
  { text: 'Every rank holder was once a student who felt like quitting — and stayed.', author: 'A gentle reminder' },
];

/** Deterministic quote for a given date (defaults to today). */
export function dailyQuote(date: Date = new Date()): MotivationQuote {
  const dayIndex = Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000
  );
  return QUOTES[Math.abs(dayIndex) % QUOTES.length];
}

export const STUDY_TIPS: string[] = [
  'Try one focused 25-minute block, then take a real 5-minute break.',
  'Revise yesterday’s topic for 10 minutes before starting something new.',
  'After a mock, review only the mistakes you marked — that is where marks hide.',
  'Write today’s three most important topics somewhere visible.',
  'Teach the topic out loud for two minutes — if you stumble, that is your gap.',
  'Keep your phone in another room during a mock. Exam conditions, always.',
];
