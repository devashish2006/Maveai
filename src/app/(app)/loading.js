export default function Loading() {
  return (
    <div className="animate-pulse space-y-4">
      <div className="h-3 w-40 rounded bg-line" />
      <div className="h-6 w-72 rounded bg-line" />
      <div className="grid gap-4 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 rounded-xl border border-line bg-white" />
        ))}
      </div>
      <div className="h-80 rounded-xl border border-line bg-white" />
    </div>
  );
}
