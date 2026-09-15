"use client";

import * as React from "react";
import { motion, type HTMLMotionProps } from "motion/react";
import { cn } from "@/lib/utils";

interface BlurFadeProps extends HTMLMotionProps<"div"> {
  children: React.ReactNode;
  blur?: string;
  duration?: number;
  delay?: number;
  yOffset?: number;
  inView?: boolean;
  inViewMargin?: string;
}

const BlurFade = React.forwardRef<HTMLDivElement, BlurFadeProps>(
  (
    {
      children,
      blur = "6px",
      duration = 0.6,
      delay = 0,
      yOffset = 6,
      className,
      inView = false,
      inViewMargin = "0px",
      ...props
    },
    ref
  ) => {
    const [isInView, setIsInView] = React.useState(!inView);
    const elementRef = React.useRef<HTMLDivElement>(null);

    React.useEffect(() => {
      if (!inView) return;

      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            setIsInView(true);
            observer.unobserve(entry.target);
          }
        },
        {
          rootMargin: inViewMargin,
        }
      );

      if (elementRef.current) {
        observer.observe(elementRef.current);
      }

      return () => observer.disconnect();
    }, [inView, inViewMargin]);

    return (
      <motion.div
        ref={ref || elementRef}
        initial={{
          opacity: 0,
          filter: `blur(${blur})`,
          y: yOffset,
        }}
        animate={
          isInView
            ? {
                opacity: 1,
                filter: "blur(0px)",
                y: 0,
              }
            : {}
        }
        transition={{
          duration,
          delay,
          ease: "easeOut",
        }}
        className={cn(className)}
        {...props}
      >
        {children}
      </motion.div>
    );
  }
);

BlurFade.displayName = "BlurFade";

export { BlurFade };
