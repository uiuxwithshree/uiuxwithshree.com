/** Which ready-made picture of the meadow suits a given sun. */
export function stillFor(altitude: number, hourAngle: number) {
  const name: 'night' | 'morning' | 'afternoon' | 'evening' = altitude < -7 ? 'night' : hourAngle < 0 ? (altitude < 25 ? 'morning' : 'afternoon') : altitude < 14 ? 'evening' : 'afternoon';
  return { src: `/hero/still-${name}.webp`, lightText: name === 'night' || name === 'evening',
    /** Filter that puts a separate cut-out in the same light. */
    grade: { night: 'brightness(.52) saturate(.5) hue-rotate(14deg)', evening: 'brightness(.86) sepia(.25)', morning: 'brightness(.97)', afternoon: '' }[name] };
}
