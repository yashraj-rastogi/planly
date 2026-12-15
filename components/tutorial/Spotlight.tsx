"use client";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

export function Spotlight({
  done,
  sfx,
  wrongClicks,
  showHint,
  hint,
  onWrongAreaClick,
  children,
}: {
  done: boolean;
  sfx: string;
  wrongClicks: number;
  showHint: boolean;
  hint: string;
  onWrongAreaClick: () => void;
  children: React.ReactNode;
}) {
  const reduced = useReducedMotion();

  return (
    <div
      className="tutSpotlightWrap"
      onClick={(e) => {
        if (e.target === e.currentTarget && !done) {
          onWrongAreaClick();
        }
      }}
    >
      <motion.div
        className="tutSpotlight"
        data-complete={done}
        animate={
          reduced || done
            ? { scale: 1 }
            : {
                scale: wrongClicks > 0 ? [1, 0.99, 1.01, 1] : 1,
              }
        }
        transition={{ type: "spring", stiffness: 420, damping: 20 }}
      >
        <div className="tutSpotlightHead">
          <span className="tutStatusLabel">
            {done ? "Step complete" : "Try this control"}
          </span>
          <AnimatePresence>
            {done && (
              <motion.span
                className="tutSfx"
                initial={
                  reduced
                    ? { opacity: 0 }
                    : { opacity: 0, scale: 0.5, rotate: -10 }
                }
                animate={
                  reduced
                    ? { opacity: 1 }
                    : { opacity: 1, scale: 1, rotate: -4 }
                }
                exit={{ opacity: 0 }}
                transition={{ type: "spring", stiffness: 450, damping: 18 }}
              >
                {sfx}
              </motion.span>
            )}
          </AnimatePresence>
        </div>
        <div className="tutSpotlightBody">{children}</div>
      </motion.div>

      {showHint && !done && (
        <p className="tutHint" role="status" aria-live="polite">
          {hint}
        </p>
      )}
    </div>
  );
}
