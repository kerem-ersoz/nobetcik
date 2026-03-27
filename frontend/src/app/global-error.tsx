"use client"

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <html lang="tr">
      <body>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "100vh", fontFamily: "system-ui, sans-serif" }}>
          <h2 style={{ fontSize: "1.5rem", fontWeight: "bold", marginBottom: "1rem" }}>Bir hata oluştu</h2>
          <button
            onClick={() => reset()}
            style={{ padding: "0.5rem 1rem", background: "#0f172a", color: "white", border: "none", borderRadius: "0.375rem", cursor: "pointer" }}
          >
            Tekrar Dene
          </button>
        </div>
      </body>
    </html>
  )
}
