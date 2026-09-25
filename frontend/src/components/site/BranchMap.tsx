"use client";

import dynamic from "next/dynamic";
import type { Branch } from "@/lib/types";

const InnerBranchMap = dynamic(() => import("./InnerBranchMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-cream-deep">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-gold border-t-transparent" />
    </div>
  ),
});

export function BranchMap({ branches }: { branches: Branch[] }) {
  return <InnerBranchMap branches={branches} />;
}
