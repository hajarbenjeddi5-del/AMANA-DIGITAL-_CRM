"use client";

import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Amana CRM application error", error);
    void fetch("/api/client-errors", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message: error.message, stack: error.stack, digest: error.digest, hash: window.location.hash }) }).catch(() => undefined);
  }, [error]);
  return <html lang="en"><body style={{ margin: 0, fontFamily: "Inter, system-ui, sans-serif", background: "#f7f9fc", color: "#10203c" }}><main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }} role="alert"><section style={{ width: "min(520px, 100%)", padding: 36, border: "1px solid #dfe6f1", borderRadius: 20, background: "white", boxShadow: "0 18px 60px rgba(16,32,60,.1)", textAlign: "center" }}><h1>Amana Digital CRM</h1><p style={{ color: "#63718b", lineHeight: 1.6 }}>The application could not finish loading. Your data is safe.</p><button onClick={() => { window.history.replaceState(null, "", "/#/dashboard"); reset(); }} style={{ border: 0, borderRadius: 10, padding: "12px 18px", background: "#5046ef", color: "white", fontWeight: 700, cursor: "pointer" }}>Retry dashboard</button></section></main></body></html>;
}
