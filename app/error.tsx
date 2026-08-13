"use client";

import { useEffect } from "react";

type ErrorPageProps = {
  error: Error & {
    digest?: string;
  };
  reset?: () => void;
};

export default function ErrorPage({
  error,
  reset,
}: ErrorPageProps) {
  useEffect(() => {
    console.error("Application error:", error);
  }, [error]);

  const handleRetry = () => {
    if (typeof reset === "function") {
      reset();
      return;
    }

    window.location.reload();
  };

  const handleGoHome = () => {
    window.location.href = "/";
  };

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: "24px",
        background: "#071a3b",
        color: "#ffffff",
      }}
    >
      <section
        style={{
          width: "min(100%, 560px)",
          padding: "32px",
          border: "1px solid rgba(255,255,255,0.14)",
          borderRadius: "20px",
          background: "#0d2852",
          boxShadow: "0 24px 70px rgba(0,0,0,0.3)",
        }}
      >
        <p
          style={{
            margin: "0 0 12px",
            color: "#ff9b9b",
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.08em",
            fontSize: "12px",
          }}
        >
          Something went wrong
        </p>

        <h1
          style={{
            margin: "0 0 12px",
            fontSize: "28px",
          }}
        >
          The CRM encountered an error
        </h1>

        <p
          style={{
            margin: "0",
            color: "#b8c7df",
            lineHeight: 1.6,
          }}
        >
          Please try again. If the problem continues, refresh the page or
          return to the dashboard.
        </p>

        {process.env.NODE_ENV === "development" && (
          <pre
            style={{
              marginTop: "20px",
              padding: "14px",
              overflowX: "auto",
              borderRadius: "10px",
              background: "#07152c",
              color: "#ffb4b4",
              fontSize: "12px",
              whiteSpace: "pre-wrap",
            }}
          >
            {error?.message || "Unknown application error"}
          </pre>
        )}

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "12px",
            marginTop: "24px",
          }}
        >
          <button
            type="button"
            onClick={handleRetry}
            style={{
              minHeight: "42px",
              padding: "10px 18px",
              border: 0,
              borderRadius: "10px",
              background: "#2f7cff",
              color: "#ffffff",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Try again
          </button>

          <button
            type="button"
            onClick={handleGoHome}
            style={{
              minHeight: "42px",
              padding: "10px 18px",
              border: "1px solid rgba(255,255,255,0.2)",
              borderRadius: "10px",
              background: "transparent",
              color: "#ffffff",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Go to dashboard
          </button>
        </div>
      </section>
    </main>
  );
}