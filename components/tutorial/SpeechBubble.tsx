"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useReducedMotion } from "framer-motion";

const noopSubscribe = () => () => {};

export function SpeechBubble({
  text,
  panelLabel,
  title,
  instruction,
  headingRef,
}: {
  text: string;
  panelLabel: string;
  title: string;
  instruction: string;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
}) {
  const reduced = useReducedMotion();
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  const [shown, setShown] = useState(text);

  useEffect(() => {
    if (!hydrated || reduced) return;
    let idx = 2;
    const timer = window.setInterval(() => {
      idx += 2;
      if (idx >= text.length) {
        setShown(text);
        window.clearInterval(timer);
      } else {
        setShown(text.slice(0, idx));
      }
    }, 20);
    return () => window.clearInterval(timer);
  }, [text, reduced, hydrated]);

  const displayed = !hydrated || reduced ? text : shown;

  return (
    <div className="tutBubble">
      <h2 ref={headingRef} tabIndex={-1} className="tutPanelTitle">
        {title}
      </h2>
      <p className="tutMetaLine">Checky, {panelLabel}</p>
      <p className="tutDialogue" aria-hidden="true">
        {displayed}
      </p>
      <p className="visually-hidden" aria-live="polite">
        {text} {instruction}
      </p>
      <p className="tutInstruction">
        <strong>Do it yourself:</strong> {instruction}
      </p>
    </div>
  );
}
