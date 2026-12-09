"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

const Digit = ({ value }: { value: number }) => {
  const reduce = useReducedMotion();
  return (
    <div className="relative w-7 h-10 sm:w-10 sm:h-14 overflow-hidden rounded-md bg-zinc-900 text-white font-mono text-xl sm:text-3xl font-bold flex items-center justify-center">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={value}
          initial={reduce ? false : { y: -40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={reduce ? { opacity: 0 } : { y: 40, opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.3 }}
          className="absolute inset-0 flex items-center justify-center"
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </div>
  );
};

export default function FlipClock({ className }: { className?: string }) {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const interval = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  const parts = [time.getHours(), time.getMinutes(), time.getSeconds()].map((n) => n.toString().padStart(2, "0"));

  return (
    <div role="timer" aria-label={`เวลา ${parts[0]}:${parts[1]} น.`} className={cn("flex items-center gap-1", className)}>
      {parts.map((p, g) => (
        <div key={g} aria-hidden="true" className="flex items-center gap-1">
          {g > 0 && <span className="text-xl sm:text-3xl font-bold opacity-70">:</span>}
          {p.split("").map((d, i) => <Digit key={i} value={Number(d)} />)}
        </div>
      ))}
    </div>
  );
}
