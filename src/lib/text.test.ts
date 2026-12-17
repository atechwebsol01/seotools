import assert from "node:assert/strict";
import { test } from "node:test";
import { analyseText, tokenize } from "./text";

test("counts words, sentences and characters", () => {
  const s = analyseText("Lagos is big. Lagos is busy!\n\nAbuja is calm.");
  assert.equal(s.words, 9);
  assert.equal(s.sentences, 3);
  assert.equal(s.paragraphs, 2);
  assert.equal(s.keywords.one[0].phrase, "lagos");
  assert.equal(s.keywords.one[0].count, 2);
});

test("keeps accented and non-Latin words whole", () => {
  assert.deepEqual(tokenize("Ọjà ń bọ̀ — café naïve"), ["ọjà", "ń", "bọ̀", "café", "naïve"]);
});

test("reading ease needs enough English text", () => {
  assert.equal(analyseText("Too short.").readingEase, null);
  const easy = analyseText("The cat sat on the mat. ".repeat(10));
  assert.ok((easy.readingEase ?? 0) > 80);
});

test("two-word phrases skip stop-word edges and need two uses", () => {
  const s = analyseText("web design in Lagos. web design for shops. the best");
  assert.deepEqual(
    s.keywords.two.map((k) => k.phrase),
    ["web design"],
  );
});
