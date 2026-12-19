import React, {useEffect, useRef, useState} from 'react';
import {
  SPLASH_FADE_MS,
  SPLASH_HOLD_MS,
  SPLASH_IMAGE_SRC,
  type SplashPhase,
} from '../utils/splashLogic';

interface SplashScreenProps {
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({onFinish}) => {
  const [phase, setPhase] = useState<SplashPhase>('visible');
  const finishedRef = useRef(false);

  const completeNow = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setPhase('done');
    onFinish();
  };

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => {
      setPhase((current) => (current === 'visible' ? 'fading' : current));
    }, SPLASH_HOLD_MS);

    const doneTimer = window.setTimeout(() => {
      completeNow();
    }, SPLASH_HOLD_MS + SPLASH_FADE_MS);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  if (phase === 'done') {
    return null;
  }

  const isFading = phase === 'fading';

  return (
    <button
      type="button"
      data-testid="app-splash-screen"
      data-splash-phase={phase}
      aria-label="Siddhivinayak Agri Consultancy — Tap anywhere to continue"
      onClick={completeNow}
      className={`fixed inset-0 z-[100] flex h-dvh w-screen cursor-pointer select-none items-center justify-center overflow-hidden border-0 bg-[#FDF6E4] p-0 transition-opacity duration-[350ms] ease-out focus:outline-none ${
        isFading ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* Ambient edge fill so wider screens and notch safe areas blend seamlessly */}
      <img
        src={SPLASH_IMAGE_SRC}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover object-center opacity-70 blur-2xl"
      />

      {/* Safe-area protected foreground splash artwork */}
      <div className="relative flex h-full w-full items-center justify-center pt-safe pb-safe px-safe-only">
        <img
          src={SPLASH_IMAGE_SRC}
          alt="Siddhivinayak Agri Consultancy — Crop Schedule"
          draggable={false}
          className="h-full w-full portrait:object-cover portrait:object-[center_18%] landscape:object-contain md:object-contain"
        />
      </div>
    </button>
  );
};
