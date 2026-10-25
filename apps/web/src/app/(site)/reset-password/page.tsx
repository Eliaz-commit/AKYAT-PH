import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Reset your password" };

export default function ResetPasswordPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12">
      <h1 className="mb-6 text-3xl font-bold tracking-tight">Reset your password</h1>
      <Suspense fallback={<div className="h-80 skeleton rounded-sheet bg-surface-sunken" />}>
        <ResetForm />
      </Suspense>
    </main>
  );
}
