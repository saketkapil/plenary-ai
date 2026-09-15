import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-xl border border-transparent bg-clip-padding text-sm font-semibold whitespace-nowrap transition-all duration-150 outline-none select-none cursor-pointer focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] text-white shadow-md shadow-red-950/40 hover:from-[#881337] hover:to-[#92400e] hover:shadow-lg hover:shadow-red-950/60 border border-amber-500/35",
        luxury:
          "bg-gradient-to-r from-[#9b2c2c] via-[#b91c1c] to-[#b45309] text-white shadow-md shadow-red-950/40 hover:from-[#881337] hover:to-[#92400e] hover:shadow-lg hover:shadow-red-950/60 border border-amber-500/35",
        glass:
          "bg-[var(--bg-card)] border border-[var(--border-color)] hover:border-amber-500/40 hover:bg-amber-500/10 text-[var(--text-primary)] hover:text-amber-200 backdrop-blur-md shadow-xs",
        outline:
          "border border-[var(--border-color)] bg-[var(--bg-input)] hover:bg-amber-500/10 hover:border-amber-500/35 hover:text-[var(--text-primary)] text-[var(--text-secondary)]",
        secondary:
          "bg-[var(--bg-card)] text-[var(--text-primary)] border border-[var(--border-color)] hover:bg-[var(--bg-card-hover)] hover:border-amber-500/30",
        ghost:
          "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-amber-500/10",
        destructive:
          "bg-rose-500/15 text-rose-400 border border-rose-500/30 hover:bg-rose-500/25 hover:text-rose-300 focus-visible:border-rose-500/40 focus-visible:ring-rose-500/20",
        link: "text-amber-500 underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 gap-2 px-3.5 rounded-xl text-xs sm:text-sm font-semibold",
        xs: "h-6 gap-1 rounded-lg px-2 text-[11px] font-medium [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 rounded-lg px-2.5 text-xs font-medium [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-11 gap-2.5 rounded-xl px-5 text-sm font-semibold",
        icon: "size-9 rounded-xl",
        "icon-xs": "size-6 rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-7 rounded-lg [&_svg:not([class*='size-'])]:size-3.5",
        "icon-lg": "size-10 rounded-xl",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
