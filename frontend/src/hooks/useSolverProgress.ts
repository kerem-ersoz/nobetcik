"use client"

import { useState, useCallback, useRef } from "react"
import { apiFetch } from "@/lib/api"
import type { Schedule } from "@/types/api"

type Stage = "queued" | "solving" | "complete" | "failed"

interface ProgressState {
  stage: Stage
  message?: string
  diagnostics?: string[]
}

export function useSolverProgress() {
  const [latest, setLatest] = useState<ProgressState | null>(null)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const isDone = latest?.stage === "complete" || latest?.stage === "failed"

  const connect = useCallback((id: string) => {
    setLatest({ stage: "queued" })

    // Poll schedule status every 1s
    intervalRef.current = setInterval(async () => {
      try {
        const schedule = await apiFetch<Schedule>(`/api/v1/schedules/${id}`)
        if (schedule.status === "draft" || schedule.status === "published") {
          setLatest({ stage: "complete" })
          if (intervalRef.current) clearInterval(intervalRef.current)
        } else if (schedule.status === "failed") {
          // Fetch diagnostics for the failure
          try {
            const diag = await apiFetch<{ diagnostics: string[] }>(`/api/v1/schedules/${id}/diagnostics`)
            setLatest({ stage: "failed", message: "Çizelge oluşturulamadı", diagnostics: diag.diagnostics })
          } catch {
            setLatest({ stage: "failed", message: "Çizelge oluşturulamadı" })
          }
          if (intervalRef.current) clearInterval(intervalRef.current)
        } else {
          setLatest({ stage: "solving" })
        }
      } catch (err) {
        // Stop polling on 404 (schedule deleted) or persistent errors
        const msg = err instanceof Error ? err.message : ""
        if (msg.includes("404") || msg.includes("not found")) {
          setLatest({ stage: "failed", message: "Çizelge bulunamadı" })
          if (intervalRef.current) clearInterval(intervalRef.current)
        }
        // Otherwise keep polling on transient errors
      }
    }, 1000)

    // Safety: stop polling after 60s
    setTimeout(() => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
        setLatest((prev) => prev?.stage === "complete" || prev?.stage === "failed" ? prev : { stage: "failed", message: "Zaman aşımı" })
      }
    }, 60000)
  }, [])

  return { latest, isDone, connect }
}
