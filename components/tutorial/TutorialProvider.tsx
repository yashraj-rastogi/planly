"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, MotionConfig } from "framer-motion";
import { TUTORIAL_STEPS, type MascotPose } from "../../lib/tutorial-steps";
import { ComicPanel } from "./ComicPanel";
import { ProgressDots } from "./ProgressDots";
import { SoundFX, playComicSound } from "./SoundFX";

const STORAGE_KEY = "planly_tutorial_done_v1";
const STORAGE_EVENT = "planly-tutorial-storage";

function subscribeCompletion(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(STORAGE_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(STORAGE_EVENT, cb);
  };
}

function readCompletion() {
  return window.localStorage.getItem(STORAGE_KEY) === "1";
}

function writeCompletion(value: boolean) {
  if (typeof window === "undefined") return;
  if (value) window.localStorage.setItem(STORAGE_KEY, "1");
  else window.localStorage.removeItem(STORAGE_KEY);
  window.dispatchEvent(new Event(STORAGE_EVENT));
}

export default function TutorialProvider() {
  const savedCompleted = useSyncExternalStore(
    subscribeCompletion,
    readCompletion,
    () => false,
  );
  const [replaying, setReplaying] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [completed, setCompleted] = useState<boolean[]>(() =>
    TUTORIAL_STEPS.map(() => false),
  );
  const [wrongClicks, setWrongClicks] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const hintTimerRef = useRef<number | null>(null);

  const step = TUTORIAL_STEPS[stepIndex];
  const stepDone = completed[stepIndex];

  const clearHintTimer = useCallback(() => {
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
  }, []);

  const focusHeading = useCallback(() => {
    requestAnimationFrame(() => {
      headingRef.current?.focus();
    });
  }, []);

  const goTo = useCallback(
    (nextIndex: number) => {
      clearHintTimer();
      setStepIndex(nextIndex);
      setWrongClicks(0);
      setShowHint(false);
      if (nextIndex === TUTORIAL_STEPS.length - 1) {
        setCompleted((prev) => {
          const next = [...prev];
          next[nextIndex] = true;
          return next;
        });
        writeCompletion(true);
      }
      playComicSound("step", soundOn);
      focusHeading();
    },
    [clearHintTimer, focusHeading, soundOn],
  );

  const handleComplete = useCallback(() => {
    clearHintTimer();
    setWrongClicks(0);
    setShowHint(false);
    setCompleted((prev) => {
      const next = [...prev];
      next[stepIndex] = true;
      return next;
    });
    if (stepIndex === TUTORIAL_STEPS.length - 1) {
      writeCompletion(true);
    }
    playComicSound("success", soundOn);
  }, [clearHintTimer, soundOn, stepIndex]);

  const handleWrongAction = useCallback(() => {
    setWrongClicks((n) => n + 1);
    playComicSound("wrong", soundOn);
    clearHintTimer();
    hintTimerRef.current = window.setTimeout(() => {
      setShowHint(true);
    }, 5000);
  }, [clearHintTimer, soundOn]);

  const handleSkip = useCallback(() => {
    clearHintTimer();
    writeCompletion(true);
    setReplaying(false);
  }, [clearHintTimer]);

  const handleReplay = useCallback(() => {
    clearHintTimer();
    writeCompletion(false);
    setReplaying(true);
    setCompleted(TUTORIAL_STEPS.map(() => false));
    setStepIndex(0);
    setWrongClicks(0);
    setShowHint(false);
    focusHeading();
  }, [clearHintTimer, focusHeading]);

  useEffect(() => () => clearHintTimer(), [clearHintTimer]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowLeft" && stepIndex > 0) {
        e.preventDefault();
        goTo(stepIndex - 1);
      } else if (
        (e.key === "ArrowRight" || e.key === "Enter") &&
        stepDone &&
        stepIndex < TUTORIAL_STEPS.length - 1 &&
        tag !== "BUTTON" &&
        tag !== "A"
      ) {
        e.preventDefault();
        goTo(stepIndex + 1);
      } else if (e.key === "Escape" && !savedCompleted) {
        handleSkip();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo, handleSkip, savedCompleted, stepDone, stepIndex]);

  if (savedCompleted && !replaying) {
    return (
      <section className="panel tutDoneCard" aria-labelledby="tut-done-title">
        <h2 id="tut-done-title">You finished the comic tour</h2>
        <p>
          Jump straight into Today to build your daily plan, or replay the
          interactive panels anytime.
        </p>
        <div className="tutInlineRow">
          <Link className="button" href="/today">
            Open Today
          </Link>
          <button type="button" className="tutTextBtn" onClick={handleReplay}>
            Replay tutorial
          </button>
        </div>
      </section>
    );
  }

  const pose: MascotPose = stepDone
    ? "celebrating"
    : wrongClicks > 0
      ? "confused"
      : step.pose;

  const bubbleText = stepDone
    ? step.doneSpeech
    : wrongClicks > 0
      ? step.wrongClickSpeech
      : step.speech;

  return (
    <MotionConfig reducedMotion="user">
      <section className="tutShell" aria-label="Interactive comic tutorial">
        <div className="tutToolbar">
          <SoundFX enabled={soundOn} onToggle={() => setSoundOn((v) => !v)} />
        </div>

        <AnimatePresence mode="wait">
          <ComicPanel
            key={step.id}
            step={step}
            pose={pose}
            bubbleText={bubbleText}
            done={stepDone}
            wrongClicks={wrongClicks}
            showHint={showHint}
            headingRef={headingRef}
            onComplete={handleComplete}
            onWrongAction={handleWrongAction}
            onReplay={handleReplay}
          />
        </AnimatePresence>

        <ProgressDots
          steps={TUTORIAL_STEPS}
          currentIndex={stepIndex}
          completed={completed}
          onSelect={goTo}
          onPrev={() => goTo(stepIndex - 1)}
          onNext={() => goTo(stepIndex + 1)}
          onSkip={handleSkip}
          onReplay={handleReplay}
        />
      </section>
    </MotionConfig>
  );
}
