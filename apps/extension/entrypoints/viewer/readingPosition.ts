export function relativeReadingPosition(
  scrollTop: number,
  scrollHeight: number,
  clientHeight: number,
): number {
  const maximum = Math.max(scrollHeight - clientHeight, 0);
  if (maximum === 0) return 0;
  return Math.min(Math.max(scrollTop / maximum, 0), 1);
}

export function scrollTopForReadingPosition(
  position: number,
  scrollHeight: number,
  clientHeight: number,
): number {
  const maximum = Math.max(scrollHeight - clientHeight, 0);
  return Math.min(Math.max(position, 0), 1) * maximum;
}
