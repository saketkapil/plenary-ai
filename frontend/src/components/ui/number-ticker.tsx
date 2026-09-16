"use client";

import * as React from "react";
import { motion, type HTMLMotionProps } from "motion/react";
import { cn } from "@/lib/utils";

interface NumberTickerProps extends HTMLMotionProps<"div"> {
  value: number;
  direction?: "up" | "down";
  delay?: number;
  duration?: number;
  decimalPlaces?: number;
  prefix?: string;
  suffix?: string;
}

const NumberTicker = React.forwardRef<HTMLDivElement, NumberTickerProps>(
  (
    {
      value,
      direction = "up",
      delay = 0,
      duration = 2,
      decimalPlaces = 0,
      prefix = "",
      suffix = "",
      className,
      ...props
    },
    ref
  ) => {
    const [isInView, setIsInView] = React.useState(false);
    const elementRef = React.useRef<HTMLDivElement>(null);

    React.useEffect(() => {
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            setIsInView(true);
            observer.unobserve(entry.target);
          }
        },
        {
          rootMargin: "0px",
        }
      );

      if (elementRef.current) {
        observer.observe(elementRef.current);
      }

      return () => observer.disconnect();
    }, []);

    return (
      <motion.div
        ref={ref || elementRef}
        className={cn(className)}
        {...props}
      >
        {isInView ? (
          <motion.span
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay, duration: 0.5 }}
          >
            {prefix}
            <AnimatedNumber
              value={value}
              delay={delay}
              duration={duration}
              decimalPlaces={decimalPlaces}
              direction={direction}
            />
            {suffix}
          </motion.span>
        ) : (
          <span>
            {prefix}0{suffix}
          </span>
        )}
      </motion.div>
    );
  }
);

NumberTicker.displayName = "NumberTicker";

interface AnimatedNumberProps {
  value: number;
  delay: number;
  duration: number;
  decimalPlaces: number;
  direction: "up" | "down";
}

const AnimatedNumber = ({
  value,
  delay,
  duration,
  decimalPlaces,
  direction,
}: AnimatedNumberProps) => {
  const startValue = direction === "down" ? value : 0;
  const endValue = direction === "down" ? 0 : value;

  return (
    <motion.span
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay, duration: 0.5 }}
    >
      <CountUp
        start={startValue}
        end={endValue}
        duration={duration}
        decimals={decimalPlaces}
        delay={delay}
      />
    </motion.span>
  );
};

interface CountUpProps {
  start: number;
  end: number;
  duration: number;
  decimals: number;
  delay: number;
}

const CountUp = ({ start, end, duration, decimals, delay }: CountUpProps) => {
  const [count, setCount] = React.useState(start);

  React.useEffect(() => {
    let animId: number;
    const timeoutId = setTimeout(() => {
      const startTime = performance.now();
      const durationMs = duration * 1000;

      const step = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / durationMs, 1);
        // Smooth quadratic ease-out curve
        const easeOut = 1 - Math.pow(1 - progress, 2);
        const current = start + (end - start) * easeOut;
        setCount(parseFloat(current.toFixed(decimals)));

        if (progress < 1) {
          animId = requestAnimationFrame(step);
        }
      };

      animId = requestAnimationFrame(step);
    }, delay * 1000);

    return () => {
      clearTimeout(timeoutId);
      if (animId) cancelAnimationFrame(animId);
    };
  }, [start, end, duration, decimals, delay]);

  return (
    <>
      {count.toLocaleString(undefined, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })}
    </>
  );
};

export { NumberTicker };
