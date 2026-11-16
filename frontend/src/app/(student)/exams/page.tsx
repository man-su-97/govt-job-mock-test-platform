import { Suspense } from "react";
import { ExamCatalogView } from "@/features/exams/ExamCatalogView";

export default function ExamsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-slate-400">Loading catalog...</div>}>
      <ExamCatalogView />
    </Suspense>
  );
}
