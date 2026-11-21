import { Suspense } from "react";
import { LiveTestsView } from "@/features/exams/LiveTestsView";

export const metadata = {
  title: "Live & Scheduled Tests - ParikshaGrid",
  description: "Join weekly All-Bengal live mock tests and state coaching events with real-time percentile ranking.",
};

export default function LiveTestsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-slate-400">Loading live arena...</div>}>
      <LiveTestsView />
    </Suspense>
  );
}
