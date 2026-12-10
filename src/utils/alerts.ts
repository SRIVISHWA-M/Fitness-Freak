import { NotificationSoundType, UserPreferences } from '../types/workout';

let audioCtx: AudioContext | null = null;
let audioUnlocked = false;
let alarmLoopId: number | null = null;

export const SOUND_TYPE_OPTIONS: { id: NotificationSoundType; label: string; description: string }[] = [
  { id: 'single', label: 'Single Beep', description: 'One crisp tone' },
  { id: 'double', label: 'Double Beep', description: 'Two ascending chimes' },
  { id: 'digital', label: 'Digital Alarm', description: 'Crisp dual-burst sports timer' },
  { id: 'voice', label: 'Voice Alert', description: '"Rest completed. Start your next set!"' },
];

export function isAudioSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  );
}

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

export function isVibrationSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function isAudioActivated(): boolean {
  if (!audioCtx) return audioUnlocked;
  return audioUnlocked && audioCtx.state === 'running';
}

function getOrCreateAudioContext(): AudioContext | null {
  if (!isAudioSupported()) return null;
  const AudioContextCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextCtor) return null;
  if (!audioCtx) {
    audioCtx = new AudioContextCtor();
  }
  return audioCtx;
}

/**
 * Must be called from a user interaction (tap/click) to satisfy mobile browser autoplay policies.
 */
export async function activateAudio(): Promise<boolean> {
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return false;

    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    // Play a silent 1-sample buffer to unlock iOS/Android Web Audio
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);

    audioUnlocked = ctx.state === 'running';
    return audioUnlocked;
  } catch {
    return false;
  }
}

function scheduleRichTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  volume: number,
  options?: {
    type?: OscillatorType;
    harmonicFreq?: number;
    harmonicGain?: number;
    filterHz?: number;
    peakGain?: number;
  }
): void {
  const now = ctx.currentTime + startOffset;
  const clampedVol = Math.max(0.02, Math.min(1, volume));
  const peak = clampedVol * (options?.peakGain ?? 0.34);

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.0001, now);
  masterGain.gain.linearRampToValueAtTime(peak, now + 0.008);
  masterGain.gain.setValueAtTime(peak, now + Math.max(0.01, duration - 0.03));
  masterGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  let destinationNode: AudioNode = masterGain;
  if (options?.filterHz) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(options.filterHz, now);
    filter.connect(masterGain);
    destinationNode = filter;
  }
  masterGain.connect(ctx.destination);

  const osc = ctx.createOscillator();
  osc.type = options?.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, now);
  osc.connect(destinationNode);
  osc.start(now);
  osc.stop(now + duration + 0.02);

  if (options?.harmonicFreq) {
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(options.harmonicFreq, now);
    subGain.gain.setValueAtTime(options.harmonicGain ?? 0.3, now);
    subOsc.connect(subGain);
    subGain.connect(destinationNode);
    subOsc.start(now);
    subOsc.stop(now + duration + 0.02);
  }
}

function ensureRunningContext(): AudioContext | null {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return null;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

export function playWarningBeep(volume: number): boolean {
  try {
    const ctx = ensureRunningContext();
    if (!ctx) return false;
    scheduleRichTone(ctx, 740, 0, 0.11, volume, {
      type: 'sine',
      harmonicFreq: 1480,
      harmonicGain: 0.2,
      peakGain: 0.26,
    });
    return true;
  } catch {
    return false;
  }
}

export function playNotificationSound(
  soundType: NotificationSoundType,
  volume: number
): boolean {
  const clampedVol = Math.max(0, Math.min(1, volume));
  if (clampedVol === 0) return true;

  if (soundType === 'voice') {
    if (isSpeechSupported()) {
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(
          'Rest completed. Start your next set!'
        );
        utterance.volume = clampedVol;
        utterance.rate = 1.0;
        utterance.pitch = 1.0;
        window.speechSynthesis.speak(utterance);
        return true;
      } catch {
        // Fallback to double beep below
      }
    }
    return playBeepPattern('double', clampedVol);
  }

  return playBeepPattern(soundType, clampedVol);
}

function playBeepPattern(
  pattern: 'single' | 'double' | 'digital',
  volume: number
): boolean {
  try {
    const ctx = ensureRunningContext();
    if (!ctx) return false;

    if (pattern === 'single') {
      scheduleRichTone(ctx, 880, 0, 0.24, volume, {
        type: 'sine',
        harmonicFreq: 1760,
        harmonicGain: 0.22,
        peakGain: 0.34,
      });
    } else if (pattern === 'double') {
      scheduleRichTone(ctx, 783.99, 0, 0.15, volume, {
        type: 'sine',
        harmonicFreq: 1567.98,
        harmonicGain: 0.2,
        peakGain: 0.32,
      });
      scheduleRichTone(ctx, 1046.5, 0.17, 0.26, volume, {
        type: 'sine',
        harmonicFreq: 2093,
        harmonicGain: 0.2,
        peakGain: 0.36,
      });
    } else {
      // Crisp 2-burst sports timer alarm (beep-beep-beep ... beep-beep-beep)
      const burstOffsets = [0, 0.11, 0.22, 0.44, 0.55, 0.66];
      burstOffsets.forEach((offset, idx) => {
        const isLast = idx === burstOffsets.length - 1;
        scheduleRichTone(ctx, 1760, offset, isLast ? 0.14 : 0.075, volume, {
          type: 'square',
          harmonicFreq: 880,
          harmonicGain: 0.35,
          filterHz: 3600,
          peakGain: 0.28,
        });
      });
    }
    return true;
  } catch {
    return false;
  }
}

export function triggerWarningVibration(): void {
  try {
    if (isVibrationSupported()) {
      navigator.vibrate(80);
    }
  } catch {
    // Ignore vibration errors
  }
}

export function triggerRestVibration(): void {
  try {
    if (isVibrationSupported()) {
      navigator.vibrate([180, 90, 220]);
    }
  } catch {
    // Ignore vibration errors
  }
}

export interface AlertResult {
  audioPlayed: boolean;
  fallbackMessage: string | null;
}

export function notifyTenSecondWarning(
  prefs: Pick<UserPreferences, 'soundEnabled' | 'soundVolume' | 'vibrationEnabled'>
): AlertResult {
  let audioPlayed = false;
  if (prefs.soundEnabled) {
    audioPlayed = playWarningBeep(prefs.soundVolume);
  }
  if (prefs.vibrationEnabled) {
    triggerWarningVibration();
  }
  return {
    audioPlayed,
    fallbackMessage: !audioPlayed ? '10 seconds remaining!' : null,
  };
}

export function notifyRestComplete(
  prefs: Pick<UserPreferences, 'soundEnabled' | 'soundType' | 'soundVolume' | 'vibrationEnabled'>
): AlertResult {
  let audioPlayed = false;
  if (prefs.soundEnabled) {
    audioPlayed = playNotificationSound(prefs.soundType, prefs.soundVolume);
  }
  if (prefs.vibrationEnabled) {
    triggerRestVibration();
  }
  return {
    audioPlayed,
    fallbackMessage: !audioPlayed ? 'Rest completed! Start your next set.' : null,
  };
}

export function stopContinuousAlarm(): void {
  if (alarmLoopId !== null && typeof window !== 'undefined') {
    window.clearInterval(alarmLoopId);
    alarmLoopId = null;
  }
  if (isSpeechSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
  if (isVibrationSupported()) {
    try {
      navigator.vibrate(0);
    } catch {
      // ignore
    }
  }
}

export function startContinuousAlarm(
  prefs: Pick<UserPreferences, 'soundEnabled' | 'soundType' | 'soundVolume' | 'vibrationEnabled'>
): AlertResult {
  stopContinuousAlarm();

  const firstResult = notifyRestComplete(prefs);
  if (typeof window !== 'undefined' && (prefs.soundEnabled || prefs.vibrationEnabled)) {
    const intervalMs = prefs.soundType === 'voice' ? 2800 : 1400;
    alarmLoopId = window.setInterval(() => {
      notifyRestComplete(prefs);
    }, intervalMs);
  }

  return firstResult;
}
