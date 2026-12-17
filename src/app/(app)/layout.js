import { requireUser } from '@/lib/auth/session';
import { Sidebar, MobileNav } from '@/components/shell/sidebar';
import { Topbar } from '@/components/shell/topbar';

export default async function AppLayout({ children }) {
  const user = await requireUser();
  return (
    <div className="min-h-screen">
      <Sidebar />
      <div className="lg:pl-64">
        <Topbar user={user} />
        <MobileNav />
        <main className="animate-fade-up mx-auto w-full max-w-[1440px] px-4 py-7 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
