import { SiteHeader } from "@/components/site-header";

// Hiker-facing pages. The operator and admin areas have their own sidebar layouts.
export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteHeader />
      <div className="flex flex-1 flex-col">{children}</div>
    </>
  );
}
