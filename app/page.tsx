import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import Link from "next/link";

export default async function Home() {
  const { userId } = await auth();
  
  if (userId) {
    redirect("/chat");
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-gray-100 px-4 py-12">
      <div className="max-w-2xl text-center">
        <h1 className="text-6xl font-bold tracking-tight text-black">Winku</h1>
        <p className="mt-4 text-xl text-gray-600">Real-time chat for teams</p>
        
        <div className="mt-10 flex flex-col gap-4 sm:flex-row sm:justify-center">
          <Link
            href="/sign-in"
            className="inline-flex h-12 items-center justify-center rounded-full bg-sky-400 px-8 font-semibold text-black transition-all hover:bg-sky-300"
          >
            Sign In
          </Link>
          <Link
            href="/sign-up"
            className="inline-flex h-12 items-center justify-center rounded-full border border-gray-300 px-8 font-semibold text-black transition-all hover:border-sky-400 hover:text-sky-500"
          >
            Create Account
          </Link>
        </div>
        
        <p className="mt-12 text-sm text-gray-400">Built with Next.js, Clerk, Convex & Tailwind</p>
      </div>
    </main>
  );
}