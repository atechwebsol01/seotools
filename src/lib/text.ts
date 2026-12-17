/** Text statistics shared by the word counter (in the browser) and the content check (on the server). */

const STOP_WORDS = new Set(
  (
    "a about above after again against all am an and any are aren't as at be because been before being below " +
    "between both but by can can't cannot could couldn't did didn't do does doesn't doing don't down during each " +
    "few for from further had hadn't has hasn't have haven't having he he'd he'll he's her here here's hers herself " +
    "him himself his how how's i i'd i'll i'm i've if in into is isn't it it's its itself let's me more most mustn't " +
    "my myself no nor not of off on once only or other ought our ours ourselves out over own same shan't she she'd " +
    "she'll she's should shouldn't so some such than that that's the their theirs them themselves then there " +
    "there's these they they'd they'll they're they've this those through to too under until up very was wasn't we " +
    "we'd we'll we're we've were weren't what what's when when's where where's which while who who's whom why why's " +
    "with won't would wouldn't you you'd you'll you're you've your yours yourself yourselves also just will may " +
    "one get like us use used using via within without yet still even much many every however per"
  ).split(" "),
);

export interface KeywordRow {
  phrase: string;
  count: number;
  /** Share of all words, in percent. */
  density: number;
}

export interface TextStats {
  words: number;
  characters: number;
  charactersNoSpaces: number;
  sentences: number;
  paragraphs: number;
  readingMinutes: number;
  /** Flesch reading ease, 0 (hard) to 100 (easy); English only. */
  readingEase: number | null;
  keywords: { one: KeywordRow[]; two: KeywordRow[]; three: KeywordRow[] };
}

export function tokenize(text: string): string[] {
  return (text.toLowerCase().normalize("NFC").match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’-]*/gu) ?? []).map((w) =>
    w.replace(/’/g, "'").replace(/['-]+$/, ""),
  );
}

function syllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  const groups = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "").match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups?.length ?? 1);
}

function topPhrases(words: string[], n: number, total: number, limit: number): KeywordRow[] {
  const counts = new Map<string, number>();
  for (let i = 0; i + n <= words.length; i++) {
    const gram = words.slice(i, i + n);
    if (STOP_WORDS.has(gram[0]) || STOP_WORDS.has(gram[n - 1])) continue;
    if (gram.some((w) => w.length < 2 || /^\d+$/.test(w))) continue;
    const phrase = gram.join(" ");
    counts.set(phrase, (counts.get(phrase) ?? 0) + 1);
  }
  return [...counts.entries()]
    .filter(([, count]) => n === 1 || count > 1)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([phrase, count]) => ({ phrase, count, density: total ? Math.round((count / total) * 10000) / 100 : 0 }));
}

export function analyseText(text: string, limit = 15): TextStats {
  const words = tokenize(text);
  const total = words.length;
  const sentences = Math.max(total ? 1 : 0, (text.match(/[.!?]+(\s|$)/g) ?? []).length);
  const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim()).length;
  const latin = words.filter((w) => /^[a-z']+$/.test(w));
  let readingEase: number | null = null;
  if (latin.length >= 30 && latin.length / Math.max(1, total) > 0.8 && sentences) {
    const syl = latin.reduce((sum, w) => sum + syllables(w), 0);
    const score = 206.835 - 1.015 * (latin.length / sentences) - 84.6 * (syl / latin.length);
    readingEase = Math.round(Math.max(0, Math.min(100, score)));
  }
  return {
    words: total,
    characters: text.length,
    charactersNoSpaces: text.replace(/\s/g, "").length,
    sentences,
    paragraphs,
    readingMinutes: Math.max(total ? 1 : 0, Math.round(total / 230)),
    readingEase,
    keywords: {
      one: topPhrases(words, 1, total, limit),
      two: topPhrases(words, 2, total, limit),
      three: topPhrases(words, 3, total, limit),
    },
  };
}

export function readingEaseLabel(score: number): string {
  if (score >= 80) return "Easy: most readers follow it at a glance";
  if (score >= 60) return "Plain English: easy for most adults";
  if (score >= 50) return "Fairly hard: fine for informed readers";
  if (score >= 30) return "Hard: long sentences or long words";
  return "Very hard: academic or legal in style";
}
