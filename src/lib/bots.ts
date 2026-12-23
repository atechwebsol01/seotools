/** Crawlers people most often ask about, shared by the robots.txt tester and generator. */

export const SEARCH_BOTS = ["Googlebot", "Bingbot", "DuckDuckBot", "YandexBot", "Applebot"];

/**
 * [user agent, who and what, kind]. "search" crawlers fetch pages to answer a question
 * and link to the source; "training" crawlers collect text for future models.
 */
export const AI_BOTS: [string, string, "search" | "training"][] = [
  ["OAI-SearchBot", "OpenAI: ChatGPT search", "search"],
  ["ChatGPT-User", "OpenAI: pages ChatGPT opens for a user", "search"],
  ["PerplexityBot", "Perplexity: search", "search"],
  ["Perplexity-User", "Perplexity: pages opened for a user", "search"],
  ["Claude-SearchBot", "Anthropic: Claude search", "search"],
  ["Claude-User", "Anthropic: pages Claude opens for a user", "search"],
  ["DuckAssistBot", "DuckDuckGo: AI answers", "search"],
  ["MistralAI-User", "Mistral: Le Chat", "search"],
  ["GPTBot", "OpenAI: training", "training"],
  ["ClaudeBot", "Anthropic: training", "training"],
  ["Google-Extended", "Google: Gemini training and grounding", "training"],
  ["Applebot-Extended", "Apple: AI training", "training"],
  ["meta-externalagent", "Meta: AI training", "training"],
  ["CCBot", "Common Crawl (used by many AI models)", "training"],
  ["Bytespider", "ByteDance", "training"],
  ["Amazonbot", "Amazon", "training"],
  ["cohere-ai", "Cohere", "training"],
];
