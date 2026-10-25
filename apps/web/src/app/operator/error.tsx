"use client";

import { ErrorPanel } from "@/components/error-panel";

// An operator page failed to load. The sidebar stays, so the team can move on.
export default function OperatorError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <ErrorPanel error={error} retry={retry} homeHref="/operator" homeLabel="Back to overview" />
  );
}
