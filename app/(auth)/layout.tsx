import { ThemeToggle } from "@/components/layout/theme-toggle";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex justify-end p-4">
        <ThemeToggle />
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pt-[8vh] pb-16">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex flex-col items-center gap-3 text-center">
            <span className="flex size-11 items-center justify-center rounded-xl bg-primary-600 text-lg font-bold text-white">
              K
            </span>
            <div>
              <p className="text-base font-semibold text-foreground">Kemasin</p>
              <p className="text-sm text-muted">Sistem Manajemen Distributor Plastik</p>
            </div>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
