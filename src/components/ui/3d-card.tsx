"use client";
import * as React from "react";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface InteractiveTravelCardProps {
  title: string; subtitle: string; imageUrl: string; actionText: string
  href?: string; onLinkClick?: () => void; onActionClick: () => void; description?: string; className?: string
}

/** การ์ดภาพเอียง 3 มิติตามเมาส์ — ใช้เป็นภาพห้อง/เตียงตัวอย่าง กดปุ่มเพื่อจอง */
export const InteractiveTravelCard = React.forwardRef<HTMLDivElement, InteractiveTravelCardProps>(
  ({ title, subtitle, imageUrl, actionText, href, onLinkClick, onActionClick, description, className }, ref) => {
    const mouseX = useMotionValue(0); const mouseY = useMotionValue(0)
    const cfg = { damping: 15, stiffness: 150 }
    const springX = useSpring(mouseX, cfg); const springY = useSpring(mouseY, cfg)
    const rotateX = useTransform(springY, [-0.5, 0.5], ["10.5deg", "-10.5deg"])
    const rotateY = useTransform(springX, [-0.5, 0.5], ["-10.5deg", "10.5deg"])
    const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
      const r = e.currentTarget.getBoundingClientRect()
      mouseX.set((e.clientX - r.left) / r.width - 0.5); mouseY.set((e.clientY - r.top) / r.height - 0.5)
    }
    const onLeave = () => { mouseX.set(0); mouseY.set(0) }
    const linkClass = "flex h-10 w-10 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm ring-1 ring-inset ring-white/30 transition-colors hover:bg-white/30"
    return (
      <motion.div ref={ref} onMouseMove={onMove} onMouseLeave={onLeave} style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
        className={cn("relative h-[26rem] w-80 max-w-full rounded-2xl bg-transparent shadow-2xl border border-border/30", className)}>
        <div style={{ transform: "translateZ(50px)", transformStyle: "preserve-3d" }} className="absolute inset-4 grid h-[calc(100%-2rem)] w-[calc(100%-2rem)] grid-rows-[1fr_auto] rounded-xl shadow-lg">
          <img src={imageUrl} alt={`${title}, ${subtitle}`} loading="lazy" className="absolute inset-0 h-full w-full rounded-xl object-cover" />
          <div className="absolute inset-0 h-full w-full rounded-xl bg-gradient-to-b from-black/20 via-transparent to-black/70" />
          <div className="relative flex flex-col justify-between rounded-xl p-4 text-white">
            <div className="flex items-start justify-between">
              <div>
                <motion.h2 style={{ transform: "translateZ(50px)" }} className="text-2xl font-bold drop-shadow">{title}</motion.h2>
                <motion.p style={{ transform: "translateZ(40px)" }} className="text-sm font-light text-white/90 drop-shadow">{subtitle}</motion.p>
              </div>
              {href ? (
                <motion.a href={href} target="_blank" rel="noopener noreferrer" whileHover={{ scale: 1.1, rotate: "2.5deg" }} whileTap={{ scale: 0.9 }} aria-label={`ดูรายละเอียด ${title}`} style={{ transform: "translateZ(60px)" }} className={linkClass}><ArrowUpRight className="h-5 w-5 text-white" /></motion.a>
              ) : (
                <motion.button type="button" onClick={onLinkClick} whileHover={{ scale: 1.1, rotate: "2.5deg" }} whileTap={{ scale: 0.9 }} aria-label={`ดูรูปขยาย ${title}`} style={{ transform: "translateZ(60px)" }} className={linkClass}><ArrowUpRight className="h-5 w-5 text-white" /></motion.button>
              )}
            </div>
            <div className="flex flex-col gap-3">
              {description && <motion.p style={{ transform: "translateZ(30px)" }} className="line-clamp-2 text-sm leading-snug text-white/90 drop-shadow">{description}</motion.p>}
              <motion.button type="button" onClick={onActionClick} whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} style={{ transform: "translateZ(40px)" }}
                className={cn("w-full rounded-lg py-3 text-center font-semibold text-white transition-colors", "bg-white/10 backdrop-blur-md ring-1 ring-inset ring-white/20 hover:bg-white/20")}>{actionText}</motion.button>
            </div>
          </div>
        </div>
      </motion.div>)
  })
InteractiveTravelCard.displayName = "InteractiveTravelCard";
