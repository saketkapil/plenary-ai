import { cn } from "@/lib/utils";
import { forwardRef } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "outline";
type Size = "sm" | "md" | "lg" | "icon" | "icon-sm";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: Variant;
    size?: Size;
    loading?: boolean;
    icon?: React.ReactNode;
}

const VARIANT_STYLES: Record<Variant, React.CSSProperties> = {
    primary: {
        background: "var(--primary)",
        color: "white",
        border: "1px solid var(--primary-dark)",
    },
    secondary: {
        background: "white",
        color: "var(--primary)",
        border: "1px solid var(--border-strong)",
    },
    ghost: {
        background: "transparent",
        color: "var(--text-secondary)",
        border: "1px solid transparent",
    },
    danger: {
        background: "#FEF2F2",
        color: "#B91C1C",
        border: "1px solid #FECACA",
    },
    outline: {
        background: "transparent",
        color: "var(--text-primary)",
        border: "1px solid var(--border-strong)",
    },
};

const HOVER_CLASSES: Record<Variant, string> = {
    primary: "hover:opacity-90",
    secondary: "hover:bg-gray-50",
    ghost: "hover:bg-gray-100",
    danger: "hover:bg-red-100",
    outline: "hover:bg-gray-50",
};

const SIZE_STYLES: Record<Size, string> = {
    sm: "h-7 px-3 text-xs gap-1.5",
    md: "h-9 px-4 text-sm gap-2",
    lg: "h-11 px-5 text-base gap-2.5",
    icon: "h-9 w-9 p-0",
    "icon-sm": "h-7 w-7 p-0",
};

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
    (
        {
            variant = "primary",
            size = "md",
            loading = false,
            icon,
            children,
            className,
            disabled,
            style,
            ...props
        },
        ref
    ) => {
        const isDisabled = disabled || loading;

        return (
            <button
                ref={ref}
                disabled={isDisabled}
                className={cn(
                    "inline-flex items-center justify-center font-medium rounded-md",
                    "transition-all duration-[var(--duration-fast)]",
                    "focus-visible:outline-2 focus-visible:outline-offset-2",
                    "disabled:opacity-50 disabled:cursor-not-allowed",
                    SIZE_STYLES[size],
                    HOVER_CLASSES[variant],
                    className
                )}
                style={{ ...VARIANT_STYLES[variant], ...style }}
                aria-busy={loading}
                {...props}
            >
                {loading ? (
                    <span
                        className="h-3.5 w-3.5 rounded-full border-2 border-t-transparent animate-spin flex-shrink-0"
                        style={{ borderColor: "currentColor", borderTopColor: "transparent" }}
                        aria-hidden="true"
                    />
                ) : (
                    icon && <span className="flex-shrink-0" aria-hidden="true">{icon}</span>
                )}
                {children && <span>{children}</span>}
            </button>
        );
    }
);

Button.displayName = "Button";
export { Button };
export default Button;
