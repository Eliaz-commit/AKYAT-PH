"use client";

import "./globals.css";
import { ErrorPanel } from "@/components/error-panel";

// The root layout itself failed, so this page brings its own <html> and <body>.
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <title>Something went wrong · AkyatPH</title>
        <ErrorPanel error={error} retry={retry} />
      </body>
    </html>
  );
}
