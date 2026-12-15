"use client";
import type { TutorialStep } from "../../lib/tutorial-steps";

export function ProgressDots({
  steps,
  currentIndex,
  completed,
  onSelect,
  onPrev,
  onNext,
  onSkip,
  onReplay,
}: {
  steps: TutorialStep[];
  currentIndex: number;
  completed: boolean[];
  onSelect: (index: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onSkip: () => void;
  onReplay: () => void;
}) {
  const isLast = currentIndex === steps.length - 1;
  const currentDone = completed[currentIndex];

  return (
    <div className="tutControls">
      <ol className="tutDots" aria-label="Comic panel progress">
        {steps.map((step, idx) => {
          const unlocked = idx === 0 || completed[idx - 1] || completed[idx];
          const active = idx === currentIndex;
          return (
            <li key={step.id}>
              <button
                type="button"
                className="tutDot"
                disabled={!unlocked}
                aria-label={`${step.panelLabel}: ${step.title}${completed[idx] ? " (completed)" : ""}`}
                aria-current={active ? "step" : undefined}
                data-done={completed[idx]}
                onClick={() => onSelect(idx)}
              >
                {idx + 1}
              </button>
            </li>
          );
        })}
      </ol>

      <div className="tutNavRow">
        <button
          type="button"
          className="tutTextBtn"
          disabled={currentIndex === 0}
          onClick={onPrev}
        >
          Back
        </button>

        <div className="tutNavRight">
          <button type="button" className="tutTextBtn" onClick={onReplay}>
            Replay
          </button>
          {!isLast && (
            <button type="button" className="tutTextBtn" onClick={onSkip}>
              Skip tutorial
            </button>
          )}
          {!isLast && (
            <button
              type="button"
              className="button"
              disabled={!currentDone}
              onClick={onNext}
            >
              Next panel
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
