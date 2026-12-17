export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Memuat halaman" className="animate-pulse">
      <div className="mb-6">
        <div className="h-7 w-48 rounded-md bg-surface-hover" />
        <div className="mt-2 h-4 w-72 rounded-md bg-surface-hover" />
      </div>
      <div className="card h-48" />
    </div>
  );
}
