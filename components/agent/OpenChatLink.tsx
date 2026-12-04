"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { rememberDiagOrigin } from "@/lib/diag-transition";

export default function OpenChatLink({
  className,
  children,
  onOpen,
}: {
  className?: string;
  children: ReactNode;
  onOpen?: () => void;
}) {
  return (
    <Link
      href="/diagnostico"
      className={className}
      onClick={() => {
        rememberDiagOrigin();
        onOpen?.();
      }}
    >
      {children}
    </Link>
  );
}
