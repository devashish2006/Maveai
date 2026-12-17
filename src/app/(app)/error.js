'use client';

import { useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button, Card } from '@/components/ui';

export default function Error({ error, reset }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <Card className="mx-auto mt-10 max-w-lg p-8 text-center">
      <div className="mx-auto flex size-10 items-center justify-center rounded-full bg-red-50 text-red-600">
        <AlertTriangle className="size-5" />
      </div>
      <h2 className="mt-3 text-base font-semibold text-navy-900">Something went wrong</h2>
      <p className="mt-1 text-[13px] text-navy-500">
        The page could not be loaded. This is often a temporary database or network issue.{error?.digest ? ` (ref ${error.digest})` : ''}
      </p>
      <div className="mt-5 flex justify-center gap-2">
        <Button onClick={() => reset()} variant="primary">
          Try again
        </Button>
        <Button href="/">Go to dashboard</Button>
      </div>
    </Card>
  );
}
