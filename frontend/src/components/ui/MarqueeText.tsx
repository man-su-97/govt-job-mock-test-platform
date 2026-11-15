"use client";

import React, { useRef, useState, useEffect } from "react";

interface MarqueeTextProps {
  /** The text string to display and conditionally animate */
  text: string;
  /** Custom typography or styling classes */
  className?: string;
  /** Speed factor in pixels per second (default: 28px/s for calm, readable pace) */
  speed?: number;
}

/**
 * MarqueeText: Intelligently detects whether text overflows its container.
 * - Fits normally: Renders static text with zero overhead.
 * - Overflows: Activates a hardware-accelerated CSS marquee with start/end pauses.
 * - Pauses on hover or focus for effortless reading.
 */
export const MarqueeText: React.FC<MarqueeTextProps> = ({
  text,
  className = "",
  speed = 28,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const [overflowDistance, setOverflowDistance] = useState<number>(0);

  useEffect(() => {
    const calculateOverflow = () => {
      if (!containerRef.current || !textRef.current) return;
      const containerWidth = containerRef.current.clientWidth;
      const textWidth = textRef.current.scrollWidth;

      if (textWidth > containerWidth) {
        // Add 12px overshoot so the trailing character is fully in view during pause
        const distance = Math.ceil(textWidth - containerWidth + 12);
        setOverflowDistance(distance);
      } else {
        setOverflowDistance(0);
      }
    };

    calculateOverflow();

    // ResizeObserver ensures dynamic updates when viewport or container size changes
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && containerRef.current) {
      observer = new ResizeObserver(() => {
        calculateOverflow();
      });
      observer.observe(containerRef.current);
    }

    return () => {
      observer?.disconnect();
    };
  }, [text]);

  const isOverflowing = overflowDistance > 0;

  // Maintain consistent scroll velocity across different text lengths:
  // Scroll phase is 25% of cycle. (distance / speed) = scrollTime.
  // totalDuration = scrollTime * 4, clamped between 4.5s and 8.0s.
  const dynamicDuration = isOverflowing
    ? Math.max(4.5, Math.min(8.0, (overflowDistance / speed) * 4))
    : 0;

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden w-full ${isOverflowing ? "marquee-fade-mask" : ""}`}
    >
      <span
        ref={textRef}
        style={
          isOverflowing
            ? ({
                "--marquee-distance": `-${overflowDistance}px`,
                "--marquee-duration": `${dynamicDuration.toFixed(2)}s`,
              } as React.CSSProperties)
            : undefined
        }
        className={`inline-block whitespace-nowrap ${
          isOverflowing ? "animate-marquee-scroll" : ""
        } ${className}`}
        title={text}
      >
        {text}
      </span>
    </div>
  );
};
