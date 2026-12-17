export function CardSkeleton({ count = 4 }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="dairy-card p-5 animate-pulse">
          <div className="flex items-center justify-between">
            <div className="h-3.5 w-28 rounded-full bg-line" />
            <div className="h-9 w-9 rounded-xl bg-saffron-soft" />
          </div>
          <div className="mt-4 h-7 w-32 rounded-lg bg-line" />
          <div className="mt-2 h-3 w-24 rounded-full bg-cream" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 6, cols = 6 }) {
  return (
    <div className="dairy-card overflow-hidden p-4 animate-pulse space-y-3">
      <div className="h-9 w-full rounded-xl bg-cream" />
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="grid gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {Array.from({ length: cols }).map((__, c) => (
            <div key={c} className="h-5 rounded-lg bg-line/70" />
          ))}
        </div>
      ))}
    </div>
  );
}
