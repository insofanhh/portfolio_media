export function fittedVideo(width: number, height: number, shortSide = 1080) {
  const scale = Math.min(1, shortSide / Math.min(width, height), (shortSide * 16 / 9) / Math.max(width, height));
  return { width: Math.max(2, Math.floor(width * scale / 2) * 2), height: Math.max(2, Math.floor(height * scale / 2) * 2) };
}
