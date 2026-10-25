"use client";

import { ErrorPanel } from "@/components/error-panel";

// An admin page failed to load. The sidebar stays.
export default function AdminError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <ErrorPanel
      error={error}
      retry={retry}
      homeHref="/admin/operators"
      homeLabel="Back to operators"
    />
  );
}
