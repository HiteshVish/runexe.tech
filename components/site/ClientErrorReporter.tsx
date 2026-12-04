"use client";

import { useEffect } from "react";

/** Reports the error name and path only. Messages, stacks, and query strings stay in the browser. */
export default function ClientErrorReporter() {
  useEffect(() => {
    function send(name: string) {
      const payload = JSON.stringify({
        name: name.replace(/[^A-Za-z0-9_:-]/g, "").slice(0, 40) || "Error",
        path: window.location.pathname,
      });
      void fetch("/api/client-error", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
      }).catch(() => undefined);
    }

    function onError(event: ErrorEvent) {
      send(event.error instanceof Error ? event.error.name : "Error");
    }
    function onRejection(event: PromiseRejectionEvent) {
      const reason = event.reason;
      send(reason instanceof Error ? reason.name : "UnhandledRejection");
    }

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  return null;
}
