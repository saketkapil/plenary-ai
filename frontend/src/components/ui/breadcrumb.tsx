"use client";

import * as React from "react";
import { motion, type HTMLMotionProps } from "motion/react";
import { ChevronRight, MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";

export interface BreadcrumbItemData {
  label: string;
  href?: string;
  isActive?: boolean;
  icon?: React.ReactNode;
}

export interface BreadcrumbProps extends React.ComponentPropsWithoutRef<"nav"> {
  items?: BreadcrumbItemData[];
  separator?: React.ReactNode;
  onNavigate?: (href: string) => void;
  children?: React.ReactNode;
}

const Breadcrumb = React.forwardRef<HTMLElement, BreadcrumbProps>(
  ({ className, items, separator, onNavigate, children, ...props }, ref) => {
    if (items && items.length > 0) {
      return (
        <nav
          ref={ref}
          aria-label="breadcrumb"
          className={cn("flex items-center", className)}
          {...props}
        >
          <BreadcrumbList>
            {items.map((item, index) => {
              const isLast = index === items.length - 1;
              const isItemActive = item.isActive ?? isLast;

              return (
                <React.Fragment key={`${item.label}-${index}`}>
                  <BreadcrumbItem>
                    {isItemActive ? (
                      <BreadcrumbPage>
                        {item.icon && <span className="mr-1.5">{item.icon}</span>}
                        {item.label}
                      </BreadcrumbPage>
                    ) : (
                      <BreadcrumbLink
                        href={item.href}
                        onClick={(e) => {
                          if (item.href && onNavigate) {
                            e.preventDefault();
                            onNavigate(item.href);
                          }
                        }}
                      >
                        {item.icon && <span className="mr-1.5">{item.icon}</span>}
                        {item.label}
                      </BreadcrumbLink>
                    )}
                  </BreadcrumbItem>
                  {!isLast && (
                    <BreadcrumbSeparator>
                      {separator}
                    </BreadcrumbSeparator>
                  )}
                </React.Fragment>
              );
            })}
          </BreadcrumbList>
        </nav>
      );
    }

    return (
      <nav
        ref={ref}
        aria-label="breadcrumb"
        className={cn("flex items-center", className)}
        {...props}
      >
        {children}
      </nav>
    );
  }
);

Breadcrumb.displayName = "Breadcrumb";

const BreadcrumbList = React.forwardRef<
  HTMLOListElement,
  React.ComponentPropsWithoutRef<"ol">
>(({ className, ...props }, ref) => (
  <ol
    ref={ref}
    className={cn(
      "flex flex-wrap items-center gap-1.5 break-words text-sm text-slate-400 sm:gap-2.5",
      className
    )}
    {...props}
  />
));
BreadcrumbList.displayName = "BreadcrumbList";

const BreadcrumbItem = React.forwardRef<
  HTMLLIElement,
  HTMLMotionProps<"li">
>(({ className, ...props }, ref) => (
  <motion.li
    ref={ref}
    initial={{ opacity: 0, x: -6 }}
    animate={{ opacity: 1, x: 0 }}
    transition={{ duration: 0.25, ease: "easeOut" }}
    className={cn("inline-flex items-center gap-1.5", className)}
    {...props}
  />
));
BreadcrumbItem.displayName = "BreadcrumbItem";

const BreadcrumbLink = React.forwardRef<
  HTMLAnchorElement,
  React.ComponentPropsWithoutRef<"a"> & {
    asChild?: boolean;
  }
>(({ className, href, ...props }, ref) => {
  return (
    <a
      ref={ref}
      href={href}
      className={cn(
        "flex items-center text-[var(--text-muted)] transition-colors duration-150 hover:text-amber-500 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-500 rounded-sm font-medium",
        className
      )}
      {...props}
    />
  );
});
BreadcrumbLink.displayName = "BreadcrumbLink";

const BreadcrumbPage = React.forwardRef<
  HTMLSpanElement,
  React.ComponentPropsWithoutRef<"span">
>(({ className, ...props }, ref) => (
  <span
    ref={ref}
    role="link"
    aria-disabled="true"
    aria-current="page"
    className={cn(
      "flex items-center font-semibold text-amber-700 dark:text-amber-300 drop-shadow-[0_0_8px_rgba(217,119,6,0.25)]",
      className
    )}
    {...props}
  />
));
BreadcrumbPage.displayName = "BreadcrumbPage";

const BreadcrumbSeparator = ({
  children,
  className,
  ...props
}: React.ComponentProps<"li">) => (
  <li
    role="presentation"
    aria-hidden="true"
    className={cn("text-slate-500 [&>svg]:size-3.5 flex items-center", className)}
    {...props}
  >
    {children ?? <ChevronRight className="h-3.5 w-3.5" />}
  </li>
);
BreadcrumbSeparator.displayName = "BreadcrumbSeparator";

const BreadcrumbEllipsis = ({
  className,
  ...props
}: React.ComponentProps<"span">) => (
  <span
    role="presentation"
    aria-hidden="true"
    className={cn("flex h-6 w-6 items-center justify-center text-slate-400", className)}
    {...props}
  >
    <MoreHorizontal className="h-4 w-4" />
    <span className="sr-only">More</span>
  </span>
);
BreadcrumbEllipsis.displayName = "BreadcrumbEllipsis";

export {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
  BreadcrumbEllipsis,
};
