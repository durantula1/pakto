import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "group/badge inline-flex h-6 w-fit shrink-0 items-center justify-center gap-1.5 overflow-hidden rounded-none border border-transparent px-2 py-0.5 font-mono text-[0.72rem] font-medium tracking-[0.04em] uppercase whitespace-nowrap transition-all focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-destructive aria-invalid:ring-destructive/20 [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a]:hover:bg-primary/80",
        approved: "border-ok bg-ok text-white [a]:hover:bg-ok/85",
        sent: "border-blue bg-transparent text-blue [a]:hover:bg-blue-tint",
        secondary:
          "bg-secondary text-secondary-foreground [a]:hover:bg-secondary/80",
        destructive:
          "border-late bg-late-tint text-late-ink focus-visible:ring-destructive/20 [a]:hover:bg-destructive/20 before:size-1.5 before:shrink-0 before:bg-current before:content-['']",
        "success-soft":
          "border-ok bg-ok-tint text-ok-ink before:size-1.5 before:shrink-0 before:bg-current before:content-['']",
        "warning-soft":
          "border-warn bg-warn-tint text-warn-ink before:size-1.5 before:shrink-0 before:bg-current before:content-['']",
        "danger-soft":
          "border-late bg-late-tint text-late-ink before:size-1.5 before:shrink-0 before:bg-current before:content-['']",
        "info-soft":
          "border-blue bg-blue-tint text-blue before:size-1.5 before:shrink-0 before:bg-current before:content-['']",
        "neutral-soft": "border-foreground/40 bg-muted text-foreground",
        "stone-soft": "border-foreground/25 bg-muted text-muted-foreground",
        "stone-struck":
          "bg-muted text-muted-foreground line-through decoration-muted-foreground/40",
        draft:
          "border-dashed border-muted-foreground/60 bg-transparent text-muted-foreground",
        "ok-tint":
          "border-ok bg-ok-tint text-ok-ink before:size-1.5 before:shrink-0 before:bg-current before:content-['']",
        "blue-tint":
          "border-blue bg-blue-tint text-blue before:size-1.5 before:shrink-0 before:bg-current before:content-['']",
        outline:
          "border-border text-foreground [a]:hover:bg-muted [a]:hover:text-muted-foreground",
        ghost: "hover:bg-muted hover:text-muted-foreground",
        link: "text-blue underline-offset-4 hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>["variant"]>;

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & {
    render?: (props: React.HTMLAttributes<HTMLElement>) => React.ReactNode;
  }) {
  if (render) {
    const renderProps = {
      "data-slot": "badge",
      "data-variant": variant,
      className: cn(badgeVariants({ variant }), className),
      ...props,
    };

    return render(renderProps);
  }

  return (
    <span
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants, type BadgeVariant };
