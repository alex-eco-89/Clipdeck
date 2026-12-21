/**
 * Creates a small, genuine, playable multi-chapter WAV podcast recording on-device
 * (zero external network fetches, 100% deterministic, works in all browsers & offline PWA).
 */
export function createDemoPodcastFile(): File {
  const sampleRate = 22050;
  const durationSec = 42; // 3 natural ~14s chapters separated by brief pauses
  const totalSamples = sampleRate * durationSec;
  const numChannels = 1;
  const bytesPerSample = 2;
  const dataByteLength = totalSamples * numChannels * bytesPerSample;

  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  // Standard RIFF/WAVE header
  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, 16, true); // 16-bit
  writeAscii(36, 'data');
  view.setUint32(40, dataByteLength, true);

  // Synthesize warm speech-cadence tones with 3 distinct chapter pauses (around 13.5s and 27.5s)
  const chapterBaseFreqs = [196, 220, 174.61];
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;

    // Deliberate pauses between chapters for smart split testing
    const inPause =
      (t > 13.0 && t < 14.3) ||
      (t > 26.8 && t < 28.2) ||
      t < 0.25 ||
      t > durationSec - 0.35;

    if (inPause) {
      view.setInt16(44 + i * 2, 0, true);
      continue;
    }

    const chapterIdx = t < 13.5 ? 0 : t < 27.5 ? 1 : 2;
    const f0 = chapterBaseFreqs[chapterIdx];

    // Syllable-like amplitude envelope (natural speaking rhythm)
    const syllable = Math.max(0, Math.sin(t * 9.5) * 0.65 + Math.sin(t * 15.2 + 1.1) * 0.35);
    const phrase = 0.55 + 0.45 * Math.sin(t * 1.45 + chapterIdx);
    const env = Math.min(1, syllable * phrase * 1.2);

    const pitchMod = 1 + 0.08 * Math.sin(t * 3.1) + 0.03 * Math.cos(t * 6.7);
    const sig =
      0.55 * Math.sin(2 * Math.PI * f0 * pitchMod * t) +
      0.28 * Math.sin(2 * Math.PI * f0 * 2 * pitchMod * t) +
      0.12 * Math.sin(2 * Math.PI * f0 * 3 * pitchMod * t);

    const sample = Math.max(-1, Math.min(1, sig * env * 0.52));
    view.setInt16(44 + i * 2, Math.round(sample * 32767), true);
  }

  return new File([buffer], 'Evening_Tech_Podcast_Ep42.wav', {
    type: 'audio/wav',
    lastModified: Date.now(),
  });
}
