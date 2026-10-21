import Link from "next/link";
import { Plus } from "lucide-react";
import { buttonClass } from "@/components/dashboard/ui";
import { getOperatorContext } from "@/lib/operator";

/** Only owners set up trips. Reads cookies, so render it inside a Suspense boundary. */
export async function NewExpeditionButton() {
  const ctx = await getOperatorContext();
  if (ctx?.role !== "owner") return null;
  return (
    <Link href="/operator/expeditions/new" className={buttonClass("primary")}>
      <Plus className="size-4" aria-hidden />
      New Expedition
    </Link>
  );
}
