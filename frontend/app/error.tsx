"use client";

import { useEffect } from "react";
import ErrorScreen from "@/components/ErrorScreen";

/** Errors in any page under the root layout. */
export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <ErrorScreen
      code="Error"
      title="Something went wrong"
      message="We couldn't load this page. Try again — if you're reporting an accident and it keeps failing, call 112."
      onRetry={reset}
      detail={error.digest}
    />
  );
}
