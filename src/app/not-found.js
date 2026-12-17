import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-center">
      <h1 className="text-lg font-semibold text-navy-900">Page not found</h1>
      <Link href="/" className="text-sm text-accent">
        Back to Maventic Engineering Intelligence
      </Link>
    </div>
  );
}
