import { useEffect, useRef, useState } from "react";
import styles from "./Soundtrack.module.css";

const SRC = "/interstellar-theme.mp3";
const VOLUME = 0.32;
const KEY = "astraeus.sound";

const readPref = () => {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
};
const writePref = (on) => {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    /* storage unavailable */
  }
};

/** Fades an <audio> element's volume to `to` over `ms`, then calls done(). */
function fade(audio, to, ms, done) {
  const from = audio.volume;
  const t0 = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - t0) / ms);
    audio.volume = from + (to - from) * k;
    if (k < 1) audio._fade = requestAnimationFrame(step);
    else done?.();
  };
  cancelAnimationFrame(audio._fade);
  audio._fade = requestAnimationFrame(step);
}

/**
 * The Interstellar theme, looping softly under the atlas. Browsers block sound until
 * the visitor interacts, so it starts on the first click or key press (unless muted).
 */
export default function Soundtrack() {
  const audioRef = useRef(null);
  const [wanted, setWanted] = useState(readPref);
  const [playing, setPlaying] = useState(false);

  const start = () => {
    let a = audioRef.current;
    if (!a) {
      a = new Audio(SRC);
      a.loop = true;
      a.preload = "auto";
      a.volume = 0;
      audioRef.current = a;
    }
    a.play()
      .then(() => {
        setPlaying(true);
        fade(a, VOLUME, 2500);
      })
      .catch(() => setPlaying(false));
  };
  const stop = () => {
    const a = audioRef.current;
    if (!a) return;
    fade(a, 0, 700, () => a.pause());
    setPlaying(false);
  };

  // first interaction anywhere unlocks audio
  useEffect(() => {
    if (!wanted || playing) return;
    const unlock = () => start();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [wanted, playing]);

  useEffect(() => () => audioRef.current?.pause(), []);

  const toggle = (e) => {
    e.stopPropagation();
    const next = !(wanted && playing);
    setWanted(next);
    writePref(next);
    if (next) start();
    else stop();
  };

  const on = wanted && playing;
  return (
    <button
      className={styles.sound}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={toggle}
      aria-pressed={on}
      aria-label={on ? "Mute soundtrack" : "Play soundtrack"}
      title={on ? "Soundtrack: Interstellar theme — click to mute" : "Play the Interstellar theme"}
    >
      <span className={styles.bars} data-on={on} aria-hidden>
        <i />
        <i />
        <i />
        <i />
      </span>
      <span className={styles.label}>{on ? "Sound on" : "Sound off"}</span>
    </button>
  );
}
