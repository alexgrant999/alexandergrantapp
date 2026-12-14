'use client'

export default function AdsError({ unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  return (
    <div className="p-4 lg:p-8">
      <h1 className="text-2xl font-bold text-[#e8e8f0]">Ads</h1>
      <div className="mt-6 max-w-2xl rounded-2xl border border-[#1e1e2e] bg-[#16161f] px-6 py-8" role="alert">
        <p className="text-sm font-semibold text-[#e07a7a]">This page could not be drawn</p>
        <p className="mt-1 text-sm text-[#c8c8d8]">Something went wrong on this side, not in Google Ads. Nothing in any account has changed.</p>
        <button
          type="button"
          onClick={() => unstable_retry()}
          className="mt-5 inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-[#1e1e2e] px-4 text-sm font-semibold text-[#e8e8f0] transition-colors hover:bg-[#252535] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b85ff]"
        >
          Try again
        </button>
      </div>
    </div>
  )
}
