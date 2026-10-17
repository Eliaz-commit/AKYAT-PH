import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "./auth-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12">
      <h1 className="mb-6 text-3xl font-bold tracking-tight">Welcome to AkyatPH</h1>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-sheet bg-surface-sunken" />}>
        <AuthForm />
      </Suspense>
    </main>
  );
}
