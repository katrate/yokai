import Link from "next/link";

export default function NotFound() {
  return (
    <main className="min-h-screen bg-[#07090f] text-gray-100 flex items-center justify-center px-4">
      <div className="max-w-md text-center space-y-4">
        <p className="text-5xl font-black bg-gradient-to-r from-purple-400 via-pink-400 to-indigo-400 bg-clip-text text-transparent">
          404
        </p>
        <h1 className="text-xl font-bold text-white">We couldn&apos;t find that page</h1>
        <p className="text-sm text-gray-400">The title may have been renamed or the link is broken.</p>
        <Link
          href="/"
          className="inline-block px-5 py-2.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-sm font-semibold transition"
        >
          Back to search
        </Link>
      </div>
    </main>
  );
}
