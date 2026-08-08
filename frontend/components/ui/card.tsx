import { cn } from "@/lib/utils";

interface CardProps {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  onClick?: () => void;
  as?: "div" | "article" | "section";
}

function Card({ children, className, style, onClick, as: As = "div" }: CardProps) {
  return (
    <As
      className={cn(
        "rounded-lg p-4",
        onClick && "cursor-pointer transition-shadow duration-[var(--duration-fast)] hover:shadow-md",
        className
      )}
      style={{
        background: "var(--bg-card)",
        border: "1px solid var(--border-subtle)",
        boxShadow: "var(--shadow-sm)",
        ...style,
      }}
      onClick={onClick}
    >
      {children}
    </As>
  );
}

export function CardHeader({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center justify-between mb-3", className)}>
      {children}
    </div>
  );
}

export function CardTitle({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <h3
      className={cn("text-sm font-semibold", className)}
      style={{ color: "var(--text-primary)" }}
    >
      {children}
    </h3>
  );
}

export function CardDescription({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn("text-sm", className)} style={{ color: "var(--text-secondary)" }}>
      {children}
    </p>
  );
}

export function CardContent({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("pt-2", className)}>
      {children}
    </div>
  );
}

export function CardFooter({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center pt-4", className)}>
      {children}
    </div>
  );
}

export { Card };
export default Card;
