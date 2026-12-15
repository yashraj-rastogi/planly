"use client";
import Link from "next/link";
import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  RECAP_ITEMS,
  type MascotPose,
  type TutorialStep,
} from "../../lib/tutorial-steps";
import { invite } from "../../lib/invite";
import { Mascot } from "./Mascot";
import { SpeechBubble } from "./SpeechBubble";
import { Spotlight } from "./Spotlight";

const REACTIONS = ["Keep going", "Well done", "You've got this", "Almost there"];

function PanelBackdrop({
  motif,
  offset,
}: {
  motif: TutorialStep["bgMotif"];
  offset: { x: number; y: number };
}) {
  const reduced = useReducedMotion();
  return (
    <motion.svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 640 240"
      className="tutBgSvg"
      animate={reduced ? undefined : { x: offset.x, y: offset.y }}
      transition={{ type: "spring", stiffness: 120, damping: 20 }}
    >
      {motif === "bolts" && (
        <g stroke="var(--ink)" strokeWidth="2" opacity="0.1" fill="none">
          <path d="M70 40 L90 90 L74 90 L94 140" />
          <path d="M540 50 L560 100 L544 100 L564 150" />
        </g>
      )}
      {motif === "tickets" && (
        <g stroke="var(--ink)" strokeWidth="2" opacity="0.1" fill="none">
          <rect x="44" y="34" width="90" height="40" />
          <rect x="490" y="150" width="90" height="40" />
          <line x1="150" y1="54" x2="470" y2="170" strokeDasharray="6 6" />
        </g>
      )}
      {motif === "folders" && (
        <g stroke="var(--ink)" strokeWidth="2" opacity="0.1" fill="none">
          <rect x="40" y="40" width="84" height="60" />
          <rect x="510" y="130" width="84" height="60" />
        </g>
      )}
      {motif === "padlocks" && (
        <g stroke="var(--ink)" strokeWidth="2" opacity="0.1" fill="none">
          <rect x="64" y="88" width="52" height="46" />
          <path d="M74 88 V72 A16 16 0 0 1 106 72 V88" />
          <rect x="520" y="88" width="52" height="46" />
          <path d="M530 88 V72 A16 16 0 0 1 562 72 V88" />
        </g>
      )}
      {motif === "bars" && (
        <g stroke="var(--ink)" strokeWidth="2" opacity="0.1" fill="none">
          <rect x="48" y="44" width="120" height="14" />
          <rect x="470" y="180" width="120" height="14" />
        </g>
      )}
      {motif === "cheers" && (
        <g stroke="var(--ink)" strokeWidth="2" opacity="0.1" fill="none">
          <path d="M60 150 L90 120 L120 150" />
          <path d="M510 80 L540 50 L570 80" />
        </g>
      )}
      {motif === "confetti" && (
        <g stroke="var(--ink)" strokeWidth="2" opacity="0.12" fill="var(--accent)">
          <rect x="56" y="42" width="14" height="14" />
          <rect x="560" y="54" width="14" height="14" />
          <rect x="110" y="180" width="12" height="12" fill="var(--sky)" />
          <rect x="512" y="176" width="12" height="12" fill="var(--sky)" />
        </g>
      )}
    </motion.svg>
  );
}

export function ComicPanel({
  step,
  pose,
  bubbleText,
  done,
  wrongClicks,
  showHint,
  headingRef,
  onComplete,
  onWrongAction,
  onReplay,
}: {
  step: TutorialStep;
  pose: MascotPose;
  bubbleText: string;
  done: boolean;
  wrongClicks: number;
  showHint: boolean;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  onComplete: () => void;
  onWrongAction: () => void;
  onReplay: () => void;
}) {
  const reduced = useReducedMotion();
  const [parallax, setParallax] = useState({ x: 0, y: 0 });

  const [inviteCode, setInviteCode] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [titleVisible, setTitleVisible] = useState(true);
  const [taskDone, setTaskDone] = useState(false);
  const [reaction, setReaction] = useState("");

  function handlePointer(e: React.PointerEvent<HTMLElement>) {
    if (reduced) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
    setParallax({ x: Math.round(-nx * 14), y: Math.round(-ny * 10) });
  }

  return (
    <motion.section
      key={step.id}
      className="tutPanel"
      aria-label={`${step.panelLabel}: ${step.title}`}
      onPointerMove={handlePointer}
      onPointerLeave={() => setParallax({ x: 0, y: 0 })}
      initial={{ opacity: 0, x: 14 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -14 }}
      transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
    >
      <PanelBackdrop motif={step.bgMotif} offset={parallax} />

      <motion.div
        className="tutPanelForeground"
        animate={
          reduced ? undefined : { x: -parallax.x * 0.35, y: -parallax.y * 0.35 }
        }
        transition={{ type: "spring", stiffness: 140, damping: 24 }}
      >
        <div className="tutMascotArea">
          <Mascot pose={pose} />
          <SpeechBubble
            key={step.id + ":" + bubbleText}
            text={bubbleText}
            panelLabel={step.panelLabel}
            title={step.title}
            instruction={step.instruction}
            headingRef={headingRef}
          />
        </div>

        <Spotlight
          done={done}
          sfx={step.sfx}
          wrongClicks={wrongClicks}
          showHint={showHint}
          hint={step.hint}
          onWrongAreaClick={onWrongAction}
        >
          {step.id === "intro" && (
            <div className="tutSandbox">
              <div className="tutSurfaceBlock">
                <strong>Asha and Ben</strong>
                <p>DSA goals and Banking exams, one daily plan each.</p>
              </div>
              <div className="tutInlineRow">
                <button type="button" className="button" onClick={onComplete}>
                  {done ? "Tour started" : "Start the tour"}
                </button>
              </div>
            </div>
          )}

          {step.id === "pair" && (
            <form
              className="tutSandbox"
              onSubmit={(e) => {
                e.preventDefault();
                const cleaned = invite(inviteCode.trim());
                if (!cleaned) {
                  setInviteError("Enter 6 valid letters or numbers like K7M2QX.");
                  onWrongAction();
                  return;
                }
                setInviteError("");
                setInviteCode(cleaned);
                onComplete();
              }}
            >
              <label className="tutFieldLabel" htmlFor="tut-invite">
                Six-character invite
              </label>
              <div className="tutInlineRow">
                <input
                  id="tut-invite"
                  className="tutTextInput"
                  value={inviteCode}
                  maxLength={6}
                  placeholder="K7M2QX"
                  autoComplete="off"
                  onChange={(e) => {
                    setInviteCode(e.target.value.toUpperCase());
                    setInviteError("");
                  }}
                />
                <button
                  type="button"
                  className="tutTextBtn"
                  onClick={() => {
                    setInviteCode("K7M2QX");
                    setInviteError("");
                  }}
                >
                  Use K7M2QX
                </button>
              </div>
              {inviteError && <p role="alert">{inviteError}</p>}
              <div className="tutInlineRow">
                <button type="submit" className="button dark">
                  {done ? "Paired with Asha" : "Join"}
                </button>
              </div>
            </form>
          )}

          {step.id === "privacy" && (
            <div className="tutSandbox">
              <div className="tutSurfaceBlock">
                <p className="tutItemMeta">High priority, Projects</p>
                <h3>Mock interview prep</h3>
                <label className="tutCheckLabel" htmlFor="tut-title-visible">
                  <input
                    id="tut-title-visible"
                    type="checkbox"
                    checked={titleVisible}
                    onChange={(e) => {
                      const next = e.currentTarget.checked;
                      setTitleVisible(next);
                      if (!next) onComplete();
                    }}
                  />
                  <span>Show title to partner</span>
                </label>
              </div>
              <div className="tutPreviewBlock" aria-live="polite">
                <strong>Partner sees</strong>
                <p className="tutItemMeta">High priority, Projects</p>
                <h3>{titleVisible ? "Mock interview prep" : "Private task"}</h3>
              </div>
            </div>
          )}

          {step.id === "commit" && (
            <div className="tutSandbox">
              <div className="tutSurfaceBlock">
                <div className="tutSplitRow">
                  <strong>You</strong>
                  <span>Today</span>
                </div>
                <p>{done ? "Committed: 0 of 2 done (0%)" : "Planning: 2 drafts ready"}</p>
              </div>
              <div className="tutInlineRow">
                <button
                  type="button"
                  className="button"
                  disabled={done}
                  onClick={onComplete}
                >
                  {done ? "Committed today" : "Commit today"}
                </button>
                {!done && (
                  <button
                    type="button"
                    className="tutTextBtn"
                    onClick={onWrongAction}
                  >
                    Rest day
                  </button>
                )}
              </div>
            </div>
          )}

          {step.id === "tick" && (
            <div className="tutSandbox">
              <div className="tutSurfaceBlock">
                <p>
                  {taskDone ? 1 : 0} of 2 committed ({taskDone ? "50%" : "0%"})
                </p>
                <progress
                  aria-label="Tutorial task progress"
                  value={taskDone ? 1 : 0}
                  max={2}
                />
              </div>
              <div className="tutSurfaceBlock">
                <p className="tutItemMeta">High priority, DSA</p>
                <h3>Solve two array problems</h3>
                <button
                  type="button"
                  className="tick"
                  aria-pressed={taskDone}
                  onClick={() => {
                    const next = !taskDone;
                    setTaskDone(next);
                    if (next) onComplete();
                  }}
                >
                  {taskDone ? "Undo done" : "Mark done"}
                </button>
              </div>
            </div>
          )}

          {step.id === "react" && (
            <div className="tutSandbox">
              <div className="tutSurfaceBlock">
                <p className="tutItemMeta">Medium priority, Banking, Done</p>
                <h3>Quant mock test</h3>
                <div
                  className="reactions"
                  role="group"
                  aria-label="React to Ben's task"
                >
                  {REACTIONS.map((label) => (
                    <button
                      type="button"
                      key={label}
                      aria-pressed={reaction === label}
                      onClick={() => {
                        const next = reaction === label ? "" : label;
                        setReaction(next);
                        if (next) onComplete();
                      }}
                    >
                      {reaction === label ? "✓ " : ""}
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step.id === "finale" && (
            <div className="tutSandbox">
              <ul className="tutRecap">
                {RECAP_ITEMS.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <div className="tutInlineRow">
                <Link className="button" href="/today" onClick={onComplete}>
                  Open Today
                </Link>
                <button
                  type="button"
                  className="tutTextBtn"
                  onClick={onReplay}
                >
                  Replay tutorial
                </button>
              </div>
            </div>
          )}
        </Spotlight>
      </motion.div>
    </motion.section>
  );
}
