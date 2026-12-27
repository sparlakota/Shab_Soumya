// Our own ringtone, played note by note in the browser: a slow, music-box waltz
// over soft chords. One pass lasts RING_SECONDS and is repeated while ringing.
export const RING_SECONDS = 5;

const C5 = 523.25, D5 = 587.33, E5 = 659.25, F5 = 698.46, G5 = 783.99, A5 = 880, B5 = 987.77, C6 = 1046.5;

const MELODY: [frequency: number, at: number][] = [
  [E5, 0], [G5, 0.28], [C6, 0.56], [B5, 0.98], [G5, 1.26],
  [A5, 1.68], [F5, 1.96], [C6, 2.24], [A5, 2.66], [G5, 2.94],
  [E5, 3.36], [F5, 3.64], [G5, 3.92], [D5, 4.2], [C5, 4.48],
];
const CHORDS: [notes: number[], at: number][] = [
  [[261.63, 329.63, 392], 0],
  [[220, 261.63, 349.23], 1.68],
  [[196, 246.94, 392], 3.36],
];

function note(ctx: BaseAudioContext, out: AudioNode, type: OscillatorType, frequency: number, at: number, length: number, level: number) {
  const tone = ctx.createOscillator();
  const volume = ctx.createGain();
  tone.type = type;
  tone.frequency.value = frequency;
  volume.gain.setValueAtTime(0.0001, at);
  volume.gain.exponentialRampToValueAtTime(level, at + 0.02);
  volume.gain.exponentialRampToValueAtTime(0.0001, at + length);
  tone.connect(volume).connect(out);
  tone.start(at);
  tone.stop(at + length + 0.05);
}

export function playRingtone(ctx: BaseAudioContext, out: AudioNode, start: number) {
  for (const [frequency, at] of MELODY) {
    note(ctx, out, "triangle", frequency, start + at, 0.9, 0.55);
    note(ctx, out, "sine", frequency * 2, start + at, 0.45, 0.14); // the bell-like shimmer
  }
  for (const [notes, at] of CHORDS) {
    for (const frequency of notes) note(ctx, out, "sine", frequency, start + at, 1.6, 0.13);
  }
}
