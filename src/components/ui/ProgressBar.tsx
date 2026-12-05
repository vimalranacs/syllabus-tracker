interface ProgressBarProps {
  value: number;
  className?: string;
  height?: "xs" | "sm" | "md";
  /** `auto` turns green only when complete, amber while in progress, grey at zero. */
  color?: "pink" | "green" | "blue" | "amber" | "rose" | "zinc" | "auto";
}

export function ProgressBar({ value, className = "", height = "sm", color = "pink" }: ProgressBarProps) {
  const heights = { xs: "h-1", sm: "h-1.5", md: "h-2" };
  const colors = {
    pink: "bg-gradient-to-r from-pink-500 to-violet-500",
    green: "bg-emerald-500",
    blue: "bg-blue-500",
    amber: "bg-amber-400",
    rose: "bg-rose-400",
    zinc: "bg-zinc-300",
  };

  const clamped = Math.max(0, Math.min(100, Math.round(value || 0)));
  const resolvedColor =
    color === "auto"
      ? clamped >= 100
        ? "green"
        : clamped > 0
          ? "amber"
          : "zinc"
      : color;

  return (
    <div className={"w-full bg-zinc-100 rounded-full overflow-hidden " + heights[height] + " " + className}>
      <div
        className={heights[height] + " " + colors[resolvedColor] + " rounded-full transition-all duration-700 ease-out"}
        style={{ width: clamped + "%" }}
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
      />
    </div>
  );
}
