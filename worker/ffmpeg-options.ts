export function ffmpegThreadLimit(value = process.env.FFMPEG_THREADS) {
  const parsed = Number(value || 2);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 8) throw new Error("FFMPEG_THREADS must be an integer from 1 to 8.");
  return String(parsed);
}
