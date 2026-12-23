import "server-only";
import { blockFix, blockMessage, detectBlock } from "./blocked";
import { FetchRefused, safeFetch, type FetchResult } from "./safe-fetch";
import { parsePage, type ParsedPage } from "./html";

export interface LoadedPage {
  response: FetchResult;
  page: ParsedPage;
  html: string;
}

/** A firewall answered instead of the site: the message names it and says what to do. */
export class Blocked extends FetchRefused {
  fix: string;
  constructor(message: string, fix: string) {
    super(message);
    this.name = "Blocked";
    this.fix = fix;
  }
}

/** Fetches a page and parses it, refusing anything that isn't HTML or is a firewall's check page. */
export async function loadPage(target: string): Promise<LoadedPage> {
  const response = await safeFetch(target);
  const type = (response.headers["content-type"] ?? "").toLowerCase();
  const block = detectBlock(response.status, response.headers, response.body);
  if (block) throw new Blocked(blockMessage(new URL(response.finalUrl).host, block, response.status), blockFix(block));
  if (response.status >= 400 && !response.body) {
    throw new FetchRefused(`The page answered ${response.status} ${response.statusText}.`);
  }
  if (type && !type.includes("html") && !type.includes("xml")) {
    throw new FetchRefused(`That address returns ${type.split(";")[0]}, not a web page.`);
  }
  if (!response.body.trim()) throw new FetchRefused(`The page at ${response.finalUrl} is empty.`);
  return { response, page: parsePage(response.body, response.finalUrl), html: response.body };
}

export const kb = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en")} ${n === 1 ? one : many}`;
