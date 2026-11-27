"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAdminSession } from "@/lib/adminAuth";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/admin", label: "Appointments" },
  { href: "/admin/barbers", label: "Barbers" },
  { href: "/admin/services", label: "Services" },
  { href: "/admin/branches", label: "Branches" },
  { href: "/admin/notifications", label: "Notifications" },
  { href: "/admin/admins", label: "Admins" },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { token, admin, ready, logout } = useAdminSession();

  const isLoginPage = pathname === "/admin/login";

  useEffect(() => {
    if (ready && !token && !isLoginPage) {
      router.replace("/admin/login");
    }
  }, [ready, token, isLoginPage, router]);

  if (isLoginPage) return <>{children}</>;

  if (!ready) return <div className="min-h-screen bg-cream" />;
  if (!token) return null;

  return (
    <div className="min-h-screen bg-cream-deep">
      <div className="flex min-h-screen">
        <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-ink text-cream md:flex">
          <div className="border-b border-cream/10 px-6 py-6">
            <p className="font-display text-lg">CNU Barbers</p>
            <p className="text-xs uppercase tracking-wide text-cream/50">Admin</p>
          </div>
          <nav className="flex-1 space-y-1 p-4">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "block rounded-lg px-4 py-2.5 text-sm transition-colors",
                  pathname === item.href
                    ? "bg-gold text-white"
                    : "text-cream/70 hover:bg-cream/10"
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="border-t border-cream/10 p-4">
            <p className="px-2 text-xs text-cream/50">{admin?.email}</p>
            <button
              onClick={() => {
                logout();
                router.push("/admin/login");
              }}
              className="mt-2 w-full rounded-lg px-4 py-2.5 text-left text-sm text-cream/70 hover:bg-cream/10"
            >
              Sign out
            </button>
          </div>
        </aside>

        <div className="flex-1">
          <header className="flex items-center justify-between border-b border-border bg-cream px-6 py-4 md:hidden">
            <p className="font-display text-lg text-ink">CNU Admin</p>
            <button
              onClick={() => {
                logout();
                router.push("/admin/login");
              }}
              className="text-xs uppercase tracking-wide text-muted"
            >
              Sign out
            </button>
          </header>
          <nav className="flex gap-1 overflow-x-auto border-b border-border bg-cream px-4 py-2 md:hidden">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "whitespace-nowrap rounded-full px-3 py-1.5 text-xs uppercase tracking-wide",
                  pathname === item.href
                    ? "bg-ink text-cream"
                    : "text-muted"
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <main className="p-6 md:p-10">{children}</main>
        </div>
      </div>
    </div>
  );
}
