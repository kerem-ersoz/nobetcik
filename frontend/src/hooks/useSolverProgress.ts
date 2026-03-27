"use client"

import { useState, useCallback, useRef } from "react"
import { apiFetch } from "@/lib/api"
import type { Schedule } from "@/types/api"

type Stage = "queued" | "solving" | "complete" | "failed"

interface ProgressState {
  stage: Stage
  message?: string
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
          setLatest({ stage: "failed", message: "Çizelge oluşturulamadı" })
          if (intervalRef.current) clearInterval(intervalRef.current)
        } else {
          setLatest({ stage: "solving" })
        }
      } catch {
        // Keep polling on transient errors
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
