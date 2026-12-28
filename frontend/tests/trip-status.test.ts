import assert from "node:assert/strict";
import { test } from "node:test";
import { compareTrips, holdTime } from "../src/lib/trip-status";

const now = Date.parse("2026-12-28T18:29:00Z");
const after = (seconds: number) => new Date(now + seconds * 1000).toISOString();

test("hold clock handles midnight in India and stops at expiry", () => {
  assert.equal(holdTime("2026-12-29T00:09:00+05:30", now), "10:00");
  assert.equal(holdTime(after(0.1), now), "0:01");
  assert.equal(holdTime(after(0), now), null);
  assert.equal(holdTime(after(-5), now), null);
});

test("short holds come first, followed by upcoming departures, refunds and history", () => {
  const trips = [
    { state: "confirmed", timestamp: after(-60) },
    { state: "confirmed", timestamp: after(500) },
    { state: "held", timestamp: after(900), expires: after(50) },
    { state: "refund_pending", timestamp: after(800) },
    { state: "held", timestamp: after(700), expires: after(100) },
    { state: "confirmed", timestamp: after(300) },
    { state: "held", timestamp: after(600), expires: after(-1) },
  ];
  assert.deepEqual(
    trips
      .slice()
      .sort((a, b) => compareTrips(a, b, now))
      .map((t) => trips.indexOf(t)),
    [2, 4, 5, 1, 3, 6, 0],
  );
});

test("active journeys and requests precede later departures and history", () => {
  const trips = [
    { state: "withdrawn", timestamp: after(400) },
    { state: "confirmed", timestamp: after(200) },
    { state: "requested", timestamp: after(800), expires: after(50) },
    { state: "started", timestamp: after(-50) },
    { state: "approval", timestamp: after(800) },
  ];
  assert.deepEqual(
    trips.sort((a, b) => compareTrips(a, b, now)).map((t) => t.state),
    ["started", "approval", "requested", "confirmed", "withdrawn"],
  );
});
