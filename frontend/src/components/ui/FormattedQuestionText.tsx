"use client";

import React from "react";
import { InlineMath, BlockMath } from "react-katex";

interface FormattedQuestionTextProps {
  text: string | null | undefined;
  className?: string;
}

interface ErrorBoundaryProps {
  fallback: string;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Resilient Error Boundary to ensure malformed LaTeX from question papers
 * never breaks the React component tree, falling back to raw text.
 */
class MathErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.warn("KaTeX rendering error, falling back to raw text:", error.message);
  }

  render() {
    if (this.state.hasError) {
      return <span className="font-mono text-slate-700">{this.props.fallback}</span>;
    }
    return this.props.children;
  }
}

// Regex matching block equations ($$...$$) first, then inline equations ($...$)
const MATH_TOKEN_REGEX = /(\$\$[\s\S]*?\$\$|\$[^\$\n]+?\$)/g;

/**
 * Rich Text Component for WBPSC Arithmetic & General Studies questions.
 * Parses and renders:
 * - Block math: $$...$$ with <BlockMath>
 * - Inline math: $...$ with <InlineMath>
 * - Regular Bengali / English text with standard <span>
 */
export const FormattedQuestionText: React.FC<FormattedQuestionTextProps> = ({
  text,
  className = "",
}) => {
  if (!text) return null;

  // Split string by math delimiters (capturing group retains math tokens in the output array)
  const segments = text.split(MATH_TOKEN_REGEX);

  return (
    <span className={`inline-block leading-relaxed ${className}`}>
      {segments.map((segment, index) => {
        if (!segment) return null;

        // Block Math: $$...$$
        if (segment.startsWith("$$") && segment.endsWith("$$") && segment.length >= 4) {
          const math = segment.slice(2, -2).trim();
          if (!math) return null;
          return (
            <MathErrorBoundary key={`block-${index}`} fallback={segment}>
              <span className="block my-2 overflow-x-auto text-center" data-testid="block-math">
                <BlockMath math={math} renderError={() => <span>{segment}</span>} />
              </span>
            </MathErrorBoundary>
          );
        }

        // Inline Math: $...$
        if (segment.startsWith("$") && segment.endsWith("$") && segment.length >= 2) {
          const math = segment.slice(1, -1).trim();
          if (!math) return null;
          return (
            <MathErrorBoundary key={`inline-${index}`} fallback={segment}>
              <span className="inline-block mx-0.5 align-middle" data-testid="inline-math">
                <InlineMath math={math} renderError={() => <span>{segment}</span>} />
              </span>
            </MathErrorBoundary>
          );
        }

        // Regular Bengali / English text
        return (
          <span key={`text-${index}`} className="whitespace-pre-line">
            {segment}
          </span>
        );
      })}
    </span>
  );
};
