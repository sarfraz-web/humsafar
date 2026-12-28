export function holdTime(expires: string, now: number) {
  const seconds = Math.max(0, Math.ceil((Date.parse(expires) - now) / 1000));
  if (!Number.isFinite(seconds) || seconds === 0) return null;
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

type Trip = { state: string; timestamp: string; expires?: string };

export function compareTrips(a: Trip, b: Trip, now: number) {
  function priority(t: Trip) {
    if (t.state === "held" && t.expires && Date.parse(t.expires) > now)
      return 0;
    if (t.state === "started" || t.state === "approval") return 1;
    if (t.state === "requested" && t.expires && Date.parse(t.expires) > now)
      return 2;
    if (t.state === "confirmed" && Date.parse(t.timestamp) > now) return 3;
    if (t.state === "refund_pending") return 4;
    return 5;
  }
  const first = priority(a),
    second = priority(b);
  if (first !== second) return first - second;
  if (first === 0 || first === 2)
    return Date.parse(a.expires!) - Date.parse(b.expires!);
  const difference = Date.parse(a.timestamp) - Date.parse(b.timestamp);
  return first === 1 || first === 3 ? difference : -difference;
}
