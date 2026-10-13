import type { ReactNode } from "react";

export function PageShell({
  title,
  subtitle,
  actions,
  children,
  className,
  headerClassName,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  headerClassName?: string;
}) {
  return (
    <div className={className || "px-6 py-6 lg:px-8 lg:py-8 max-w-[1600px] mx-auto"}>
      <div className={headerClassName || "flex flex-wrap items-end justify-between gap-4 mb-6"}>
        <div>
          <h1 className="!text-[28px]">{title}</h1>
          {subtitle && <p className="text-[13.5px] text-muted-foreground mt-1">{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}