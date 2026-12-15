"use client";
import { motion, useReducedMotion } from "framer-motion";
import type { MascotPose } from "../../lib/tutorial-steps";

const POSE_ANIM = {
  idle: { scaleX: 1, scaleY: 1, y: 0, rotate: 0 },
  talking: { scaleX: [1, 1.04, 0.98, 1], scaleY: [1, 0.95, 1.03, 1], y: [0, -3, 0], rotate: 0 },
  celebrating: { scaleX: [1, 0.9, 1.12, 1], scaleY: [1, 1.12, 0.9, 1], y: [0, -10, 0], rotate: [-3, 3, 0] },
  confused: { scaleX: [1, 1.06, 0.96, 1], scaleY: [1, 0.94, 1.02, 1], y: 0, rotate: [-6, 4, -3] },
};

const POSE_ALT: Record<MascotPose, string> = {
  idle: "Checky mascot standing ready",
  talking: "Checky mascot speaking with excitement",
  celebrating: "Checky mascot celebrating success",
  confused: "Checky mascot looking puzzled",
};

export function Mascot({ pose }: { pose: MascotPose }) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      className="tutMascot"
      initial={{ opacity: 0, scale: 0.94 }}
      animate={
        reduced
          ? { opacity: 1 }
          : { opacity: 1, ...POSE_ANIM[pose] }
      }
      transition={{ type: "spring", stiffness: 380, damping: 22 }}
    >
      <svg
        viewBox="0 0 156 156"
        width="124"
        height="124"
        className="tutMascotSvg"
        role="img"
        aria-label={POSE_ALT[pose]}
        focusable="false"
      >
        {/* Hard offset shadow */}
        <rect x="28" y="26" width="104" height="106" fill="var(--ink)" />
        {/* Body */}
        <rect
          x="22"
          y="20"
          width="104"
          height="106"
          fill={pose === "celebrating" ? "var(--accent)" : "var(--surface)"}
          stroke="var(--ink)"
          strokeWidth="4"
        />
        {/* Header strip */}
        <rect
          x="22"
          y="20"
          width="104"
          height="24"
          fill={pose === "confused" ? "var(--sky)" : pose === "celebrating" ? "var(--sky)" : "var(--accent)"}
          stroke="var(--ink)"
          strokeWidth="4"
        />
        {/* Checkmark emblem */}
        <path
          d="M34 32 L39 37 L48 27"
          fill="none"
          stroke="var(--ink)"
          strokeWidth="3.5"
          strokeLinecap="square"
        />
        {/* Eyes */}
        {pose === "confused" ? (
          <g>
            <circle cx="52" cy="70" r="6" fill="var(--ink)" />
            <circle cx="94" cy="66" r="4" fill="var(--ink)" />
            <line x1="42" y1="56" x2="62" y2="59" stroke="var(--ink)" strokeWidth="3.5" />
            <line x1="84" y1="56" x2="104" y2="52" stroke="var(--ink)" strokeWidth="3.5" />
          </g>
        ) : pose === "celebrating" ? (
          <g>
            <path d="M44 70 Q53 60 62 70" fill="none" stroke="var(--ink)" strokeWidth="4" />
            <path d="M84 70 Q93 60 102 70" fill="none" stroke="var(--ink)" strokeWidth="4" />
          </g>
        ) : (
          <g>
            <circle cx="53" cy="68" r="5.5" fill="var(--ink)" />
            <circle cx="93" cy="68" r="5.5" fill="var(--ink)" />
          </g>
        )}
        {/* Mouth */}
        {pose === "celebrating" ? (
          <path d="M54 90 Q73 108 92 90" fill="none" stroke="var(--ink)" strokeWidth="4" />
        ) : pose === "talking" ? (
          <rect
            x="61"
            y="88"
            width="24"
            height="14"
            fill="var(--sky)"
            stroke="var(--ink)"
            strokeWidth="3"
          />
        ) : pose === "confused" ? (
          <path d="M56 97 Q64 90 73 97 Q82 104 90 95" fill="none" stroke="var(--ink)" strokeWidth="3.5" />
        ) : (
          <path d="M58 95 Q73 101 88 95" fill="none" stroke="var(--ink)" strokeWidth="3.5" />
        )}
        {/* Pose props */}
        {pose === "talking" && (
          <path d="M126 76 L142 60" stroke="var(--ink)" strokeWidth="5" strokeLinecap="square" />
        )}
        {pose === "confused" && (
          <g transform="translate(110,6)">
            <rect x="3" y="3" width="32" height="24" fill="var(--ink)" />
            <rect width="32" height="24" fill="var(--sky)" stroke="var(--ink)" strokeWidth="3" />
            <text x="16" y="17" textAnchor="middle" fontSize="15" fontWeight="900" fill="var(--ink)">?</text>
          </g>
        )}
        {pose === "celebrating" && (
          <g transform="translate(108,6)">
            <rect x="3" y="3" width="34" height="24" fill="var(--ink)" />
            <rect width="34" height="24" fill="var(--paper)" stroke="var(--ink)" strokeWidth="3" />
            <text x="17" y="17" textAnchor="middle" fontSize="14" fontWeight="900" fill="var(--ink)">★</text>
          </g>
        )}
      </svg>
    </motion.div>
  );
}
