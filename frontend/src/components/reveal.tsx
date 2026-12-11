"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";

export function Reveal({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      className={className}
      initial={false}
      whileInView={reduceMotion ? undefined : { y: [7, 0] }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.38, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  );
}
