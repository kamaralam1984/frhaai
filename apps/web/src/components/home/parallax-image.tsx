"use client";

import Image, { type StaticImageData } from "next/image";
import { motion, useReducedMotionConfig, useScroll, useTransform } from "motion/react";
import { useRef } from "react";
import { cn } from "@/lib/utils";

/** Photo that drifts slightly slower than the page while scrolling. Static under reduced motion. */
export function ParallaxImage({
  src,
  alt,
  className,
  imgClassName,
  sizes,
  strength = 40,
}: {
  src: StaticImageData;
  alt: string;
  className?: string;
  imgClassName?: string;
  sizes: string;
  strength?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotionConfig();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [-strength, strength]);

  return (
    <div ref={ref} className={cn("relative overflow-hidden bg-surface-2", className)}>
      <motion.div style={reduce ? undefined : { y }} className="absolute -inset-y-12 inset-x-0">
        <Image src={src} alt={alt} fill placeholder="blur" sizes={sizes} className={cn("object-cover", imgClassName)} />
      </motion.div>
    </div>
  );
}
