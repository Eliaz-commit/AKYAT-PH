"use client";

import { ErrorPanel } from "@/components/error-panel";

// A hiker page failed to load. The site header and footer stay.
export default function SiteError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return <ErrorPanel error={error} retry={retry} />;
}
