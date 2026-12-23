import assert from "node:assert/strict";
import { test } from "node:test";
import { AREA_IDS, checksParam, parseChecks } from "./areas";

test("reads the picked audit areas from the address", () => {
  assert.deepEqual(parseChecks("links,speed"), ["speed", "links"]);
  assert.deepEqual(parseChecks("speed,nonsense"), ["speed"]);
  assert.deepEqual(parseChecks(""), AREA_IDS);
  assert.deepEqual(parseChecks(null), AREA_IDS);
  assert.deepEqual(parseChecks("nonsense"), AREA_IDS);
});

test("writes the picked areas back, empty for everything", () => {
  assert.equal(checksParam(["links", "speed"]), "speed,links");
  assert.equal(checksParam(AREA_IDS), "");
  assert.equal(checksParam([]), "");
});
