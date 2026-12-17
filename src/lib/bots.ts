/** Crawlers people most often ask about, shared by the robots.txt tester and generator. */

export const SEARCH_BOTS = ["Googlebot", "Bingbot", "DuckDuckBot", "YandexBot", "Applebot"];

/** [user agent, who and what, kind] */
export const AI_BOTS: [string, string, "search" | "training"][] = [
  ["GPTBot", "OpenAI: training", "training"],
  ["OAI-SearchBot", "OpenAI: ChatGPT search", "search"],
  ["ChatGPT-User", "OpenAI: fetches pages for users", "search"],
  ["PerplexityBot", "Perplexity: search", "search"],
  ["Google-Extended", "Google: Gemini training", "training"],
  ["Applebot-Extended", "Apple: AI training", "training"],
  ["meta-externalagent", "Meta: AI training", "training"],
  ["CCBot", "Common Crawl (used by many AI models)", "training"],
  ["Bytespider", "ByteDance", "training"],
  ["Amazonbot", "Amazon", "training"],
];
