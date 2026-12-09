"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const MUTE_STORAGE_KEY = "bornoza_games_muted_v1";

export function useGameSound() {
  const [muted, setMuted] = useState(false);
  const ctxRef = useRef(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(MUTE_STORAGE_KEY);
      if (saved === "true") setMuted(true);
    } catch {
      // Ignore storage errors in restricted WebViews
    }
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(MUTE_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const playTone = useCallback(
    (freq, duration = 0.09, type = "sine", volume = 0.05, delay = 0) => {
      if (muted || typeof window === "undefined") return;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        if (!ctxRef.current) {
          ctxRef.current = new AudioCtx();
        }
        const ctx = ctxRef.current;
        if (ctx.state === "suspended") {
          void ctx.resume().catch(() => {});
        }
        const now = ctx.currentTime + delay;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(volume, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + duration + 0.02);
      } catch {
        // Silently ignore audio playback issues
      }
    },
    [muted]
  );

  const playTap = useCallback(() => {
    playTone(520, 0.05, "triangle", 0.04);
  }, [playTone]);

  const playSuccess = useCallback(() => {
    playTone(587.33, 0.09, "sine", 0.05, 0);
    playTone(880, 0.14, "sine", 0.05, 0.07);
  }, [playTone]);

  const playError = useCallback(() => {
    playTone(240, 0.12, "sawtooth", 0.035, 0);
  }, [playTone]);

  const playComplete = useCallback(() => {
    playTone(523.25, 0.1, "sine", 0.05, 0);
    playTone(659.25, 0.1, "sine", 0.05, 0.08);
    playTone(783.99, 0.12, "sine", 0.05, 0.16);
    playTone(1046.5, 0.2, "sine", 0.06, 0.24);
  }, [playTone]);

  return { muted, toggleMute, playTap, playSuccess, playError, playComplete };
}
