import { SearchX } from 'lucide-react';
import { Button, Card } from '@/components/ui';

export default function NotFound() {
  return (
    <Card className="mx-auto mt-10 max-w-lg p-8 text-center">
      <div className="mx-auto flex size-10 items-center justify-center rounded-full bg-accent-soft text-accent">
        <SearchX className="size-5" />
      </div>
      <h2 className="mt-3 text-base font-semibold text-navy-900">Not found</h2>
      <p className="mt-1 text-[13px] text-navy-500">This item does not exist, or you do not have access to it.</p>
      <div className="mt-5">
        <Button href="/" variant="primary">
          Go to dashboard
        </Button>
      </div>
    </Card>
  );
}
