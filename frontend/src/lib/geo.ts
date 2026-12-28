export type Point = [number, number];
export const hubs: Record<string, [string, number, number][]> = {
  pune: [
    ["Swargate bus stand", 18.5018, 73.8636],
    ["Pune Junction", 18.5286, 73.8745],
    ["Shivajinagar station", 18.5315, 73.8516],
  ],
  mumbai: [
    ["Dadar TT Circle", 19.0179, 72.8466],
    ["Bandra station", 19.0546, 72.8402],
    ["Mumbai Central", 18.9696, 72.8194],
  ],
  bengaluru: [
    ["Silk Board junction", 12.9177, 77.6238],
    ["KSR Bengaluru station", 12.9784, 77.5694],
    ["Yeshwantpur station", 13.0238, 77.5502],
  ],
  mysuru: [
    ["Suburban bus stand", 12.3131, 76.6585],
    ["Mysuru Junction", 12.3169, 76.6455],
    ["Mysuru airport", 12.2301, 76.6558],
  ],
  delhi: [
    ["Dhaula Kuan metro station", 28.5919, 77.1617],
    ["Kashmere Gate ISBT", 28.6674, 77.2301],
    ["New Delhi station", 28.6429, 77.2198],
  ],
  jaipur: [
    ["Sindhi Camp bus stand", 26.9244, 75.799],
    ["Jaipur Junction", 26.9198, 75.7868],
    ["Gandhi Nagar station", 26.8732, 75.795],
  ],
};
export function closest(
  lat: number,
  lng: number,
  city?: string,
  catalog?: readonly {
    id: string;
    name: string;
    latitude?: number;
    longitude?: number;
  }[],
) {
  const rad = Math.PI / 180;
  const locations: typeof hubs = { ...hubs };
  for (const entry of catalog ?? []) {
    if (
      !locations[entry.id] &&
      entry.latitude !== undefined &&
      entry.longitude !== undefined
    )
      locations[entry.id] = [[entry.name, entry.latitude, entry.longitude]];
  }
  return Object.entries(locations)
    .filter(([id]) => !city || city === id)
    .flatMap(([id, places]) =>
      places.map(([name, x, y]) => {
        const a =
          Math.sin(((lat - x) * rad) / 2) ** 2 +
          Math.cos(lat * rad) *
            Math.cos(x * rad) *
            Math.sin(((lng - y) * rad) / 2) ** 2;
        return { id, name, d: 12742 * Math.asin(Math.sqrt(Math.min(1, a))) };
      }),
    )
    .filter((p) => p.d <= 80)
    .sort((a, b) => a.d - b.d)
    .slice(0, 3);
}

export function decodeRoute(value: string): Point[] {
  let pos = 0,
    lat = 0,
    lon = 0;
  function next() {
    let bits = 0;
    for (let i = 0; i <= 25 && pos < value.length; i += 5) {
      const b = value.charCodeAt(pos++) - 63;
      if (b < 0 || b > 63) break;
      bits |= (b & 31) << i;
      if (b < 32) return bits & 1 ? ~(bits >>> 1) : bits >>> 1;
    }
    throw Error("Invalid route");
  }
  const line: Point[] = [];
  try {
    while (pos < value.length) {
      lat += next();
      lon += next();
      if (Math.abs(lat) > 9000000 || Math.abs(lon) > 18000000) return [];
      line.push([lat / 1e5, lon / 1e5]);
    }
  } catch {
    return [];
  }
  return line;
}
