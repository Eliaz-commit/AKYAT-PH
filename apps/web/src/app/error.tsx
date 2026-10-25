"use client";

import { ErrorPanel } from "@/components/error-panel";

// Catches failures in the area layouts themselves (site, operator, admin).
export default function RootError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return <ErrorPanel error={error} retry={retry} />;
}
