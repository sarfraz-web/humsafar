import assert from "node:assert/strict";
import { test } from "node:test";
import { closest, decodeRoute } from "../src/lib/geo";
import phrases from "../src/lib/phrases.json";
test("nearest supported public hub by GPS, scoped to chosen city", () => {
  assert.equal(closest(18.5286, 73.8745)[0].name, "Pune Junction");
  assert.equal(closest(18.5286, 73.8745, "mumbai").length, 0);
  assert.equal(closest(0, 0).length, 0);
});
test("decodes route coordinates and rejects truncated shapes", () => {
  assert.deepEqual(decodeRoute("??AA"), [
    [0, 0],
    [0.00001, 0.00001],
  ]);
  assert.deepEqual(decodeRoute("???"), []);
});
test("localized UI vocabulary has both translations", () => {
  for (const [en, pair] of Object.entries(phrases)) {
    assert.equal(pair.length, 2, en);
    for (const text of pair) assert.match(text, /[\u0900-\u097F]/, en);
  }
});

test("GPS ranks provider centres beyond the original landmarks", () => {
  const cities = [
    { id: "in-123456", name: "Chennai", latitude: 13.08, longitude: 80.27 },
  ];
  assert.equal(closest(13.08, 80.27, undefined, cities)[0].id, cities[0].id);
  assert.equal(closest(13.08, 80.27).length, 0);
});
