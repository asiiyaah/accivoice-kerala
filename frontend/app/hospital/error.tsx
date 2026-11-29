"use client";

import { useEffect } from "react";
import ErrorScreen from "@/components/ErrorScreen";

export default function AreaError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <ErrorScreen
      tone="dark"
      code="Error"
      title="Something went wrong"
      message="This screen hit an unexpected error. Try again; your other open screens are not affected."
      home={{ href: "/hospital", label: "Back to hospital desk" }}
      onRetry={reset}
      detail={error.digest}
    />
  );
}
