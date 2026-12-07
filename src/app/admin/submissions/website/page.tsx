"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function LegacyWebsiteSubmissionsRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/admin/website-signups");
  }, [router]);

  return (
    <div className="py-16 text-center text-xs font-mono text-text-subtle">
      Redirecting to Website Signups...
    </div>
  );
}
