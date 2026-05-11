type AuthLayoutProps = {
  children: React.ReactNode;
};

export default function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--bg-primary)] p-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <h1 className="text-4xl font-bold text-[var(--text-primary)]">Winku</h1>
          <p className="mt-2 text-[var(--text-muted)]">Real-time chat for teams</p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-secondary)] p-6">
          {children}
        </div>
      </div>
    </main>
  );
}