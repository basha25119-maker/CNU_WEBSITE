"use client";

import { motion, useScroll, useTransform } from "framer-motion";

/**
 * A large, faint scissor watermark fixed behind the page content that
 * rotates as the visitor scrolls — purely decorative, never intercepts
 * clicks or affects layout.
 */
export function ScrollScissors() {
  const { scrollYProgress } = useScroll();
  const rotate = useTransform(scrollYProgress, [0, 1], [0, 900]);
  const scale = useTransform(scrollYProgress, [0, 0.5, 1], [1, 1.15, 1]);

  return (
    <motion.div
      aria-hidden
      style={{ rotate, scale }}
      className="pointer-events-none fixed -right-32 top-1/3 z-[3] hidden text-ink/[0.05] md:block lg:-right-20"
    >
      <svg
        width="560"
        height="560"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="6" cy="6" r="2.6" />
        <circle cx="6" cy="18" r="2.6" />
        <line x1="8.2" y1="7.4" x2="21" y2="17.5" />
        <line x1="8.2" y1="16.6" x2="21" y2="6.5" />
        <line x1="8.2" y1="12" x2="12.5" y2="12" />
      </svg>
    </motion.div>
  );
}
