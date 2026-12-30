export interface Sun {
  /** Degrees above the horizon. */
  altitude: number;
  /** Degrees: about -90 in the morning, 0 at local noon, +90 in the evening. */
  hourAngle: number;
}

/** Sun at the IST reference meridian (82.5°E), latitude 23.5°N. `date` is absolute; add no offset. */
export function sunAt(date: Date, lat = 23.5, lon = 82.5): Sun {
  const r = Math.PI / 180, d = date.getTime() / 864e5 + 2440587.5 - 2451545;
  const g = (357.529 + 0.98560028 * d) * r, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * r, e = 23.439 * r;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const h = (18.697374558 + 24.06570982441908 * d) * 15 * r + lon * r - ra, p = lat * r;
  const alt = Math.asin(Math.sin(p) * Math.sin(dec) + Math.cos(p) * Math.cos(dec) * Math.cos(h));
  return { altitude: alt / r, hourAngle: Math.atan2(Math.sin(h), Math.cos(h)) / r };
}
