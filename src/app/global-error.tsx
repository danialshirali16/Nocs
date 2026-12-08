"use client"

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <html lang="en">
      <head>
        <style>{`
          :root {
            --ge-bg: #ffffff;
            --ge-fg: #37352f;
            --ge-muted: #787774;
            --ge-mark-bg: #37352f;
            --ge-mark-fg: #ffffff;
            --ge-primary: #2383e2;
            --ge-primary-hover: #1b6ec2;
          }
          @media (prefers-color-scheme: dark) {
            :root {
              --ge-bg: #191919;
              --ge-fg: #ebebea;
              --ge-muted: #9b9a97;
              --ge-mark-bg: #ebebea;
              --ge-mark-fg: #191919;
              --ge-primary: #2383e2;
              --ge-primary-hover: #3390ec;
            }
          }
          .ge-btn:hover { background: var(--ge-primary-hover) !important; }
          .ge-btn:focus-visible { outline: 2px solid var(--ge-primary); outline-offset: 2px; }
        `}</style>
      </head>
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          background: "var(--ge-bg)",
          color: "var(--ge-fg)",
          fontFamily: "ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif",
          WebkitFontSmoothing: "antialiased",
        }}
      >
        <main style={{ width: "100%", maxWidth: 420, padding: "48px 20px", boxSizing: "border-box" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span
              aria-hidden="true"
              style={{
                width: 28,
                height: 28,
                borderRadius: 6,
                background: "var(--ge-mark-bg)",
                color: "var(--ge-mark-fg)",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 13,
                fontWeight: 700,
              }}
            >
              F
            </span>
            <span style={{ fontSize: 15, fontWeight: 600, letterSpacing: "-0.01em" }}>Folio</span>
          </div>
          <h1
            style={{
              fontSize: 26,
              lineHeight: "32px",
              fontWeight: 700,
              letterSpacing: "-0.025em",
              margin: "32px 0 0",
            }}
          >
            Folio could not start
          </h1>
          <p style={{ color: "var(--ge-muted)", fontSize: 13, lineHeight: "22px", margin: "8px 0 0" }}>
            An unexpected error occurred. Your documents are safe.
          </p>
          <button
            type="button"
            onClick={reset}
            className="ge-btn"
            style={{
              marginTop: 24,
              height: 34,
              padding: "0 14px",
              borderRadius: 6,
              border: 0,
              background: "var(--ge-primary)",
              color: "#ffffff",
              fontSize: 13,
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  )
}
