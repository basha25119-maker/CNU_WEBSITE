export default function Loading() {
  return (
    <div className="page-enter flex min-h-[70vh] items-center justify-center" role="status" aria-label="Loading">
      <div className="h-9 w-9 animate-spin rounded-full border-2 border-gold border-t-transparent" />
    </div>
  );
}
