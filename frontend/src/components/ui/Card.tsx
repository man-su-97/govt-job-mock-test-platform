import React from "react";

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}

export const Card: React.FC<CardProps> = ({
  children,
  className = "",
  onClick,
  ...props
}) => {
  return (
    <div
      onClick={onClick}
      className={`bg-brand-surface-card rounded-app border border-slate-200/80 shadow-soft p-4 ${
        onClick ? "cursor-pointer hover:border-slate-300 transition-colors" : ""
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};
