export default function Home() {
  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-16">
      <section className="w-full max-w-3xl rounded-3xl border border-slate-200 bg-white p-8 shadow-sm sm:p-12">
        <p className="mb-4 text-sm font-semibold uppercase tracking-[0.18em] text-brand-primary">
          Zevunio
        </p>
        <h1 className="max-w-2xl text-4xl font-semibold tracking-tight text-brand-ink sm:text-5xl">
          Discover beyond your campus.
        </h1>
        <p className="mt-5 max-w-xl text-lg leading-8 text-slate-600">
          A home for student opportunities, from hackathons and workshops to internships and scholarships.
        </p>
        <p className="mt-8 text-sm text-slate-500">The product foundation is ready for the next phase.</p>
      </section>
    </main>
  );
}
