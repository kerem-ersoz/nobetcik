"use client"

import { useState, useMemo } from "react"
import { useAvailability, useMyProfile, submitAvailability, deleteAvailability } from "@/hooks/useApi"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ChevronLeft, ChevronRight, Trash2 } from "lucide-react"
import { toast } from "sonner"
import {
  format,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  addMonths,
  subMonths,
  isSameMonth,
  getDay,
  isToday,
  isBefore,
  startOfDay,
} from "date-fns"
import { tr } from "date-fns/locale"
import { cn } from "@/lib/utils"
import type { AvailabilityStatus } from "@/types/api"

const DAY_LABELS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"]

export default function AvailabilityPage() {
  const { data: profile, isLoading: profileLoading } = useMyProfile()
  const doctorId = profile?.id ?? null
  const { data: availability, isLoading: availLoading } = useAvailability(doctorId)

  const [currentMonth, setCurrentMonth] = useState(() => startOfMonth(new Date()))
  const [selectedDates, setSelectedDates] = useState<Map<string, AvailabilityStatus>>(new Map())
  const [saving, setSaving] = useState(false)

  const isLoading = profileLoading || availLoading

  // Map of existing availability by date string
  const availMap = useMemo(() => {
    const map = new Map<string, { id: string; status: AvailabilityStatus }>()
    availability?.forEach((a) => {
      map.set(a.date, { id: a.id, status: a.status })
    })
    return map
  }, [availability])

  const days = eachDayOfInterval({
    start: startOfMonth(currentMonth),
    end: endOfMonth(currentMonth),
  })

  // Offset for first day of month (Monday=0)
  const firstDayOffset = (getDay(days[0]) + 6) % 7

  function toggleDate(dateStr: string, day: Date) {
    if (isBefore(day, startOfDay(new Date()))) return

    const newMap = new Map(selectedDates)
    if (newMap.has(dateStr)) {
      const current = newMap.get(dateStr)!
      if (current === "blocked") {
        newMap.set(dateStr, "preferred")
      } else {
        newMap.delete(dateStr)
      }
    } else {
      newMap.set(dateStr, "blocked")
    }
    setSelectedDates(newMap)
  }

  async function handleSave() {
    if (selectedDates.size === 0) return
    setSaving(true)
    try {
      await submitAvailability({
        entries: Array.from(selectedDates.entries()).map(([date, status]) => ({
          date,
          status,
        })),
      })
      toast.success("Uygunluk bilgisi kaydedildi")
      setSelectedDates(new Map())
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Hata oluştu")
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteAvailability(id: string) {
    try {
      await deleteAvailability(id)
      toast.success("Uygunluk bilgisi silindi")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Hata oluştu")
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Uygunluk Takvimi</h1>
        <p className="text-sm text-muted-foreground">
          Müsait olmadığınız günleri işaretleyin. Tıklayarak: kırmızı = müsait değil, yeşil = tercih
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <Button variant="ghost" size="icon" onClick={() => setCurrentMonth(subMonths(currentMonth, 1))} aria-label="Önceki ay">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <CardTitle className="text-base">
              {format(currentMonth, "MMMM yyyy", { locale: tr })}
            </CardTitle>
            <Button variant="ghost" size="icon" onClick={() => setCurrentMonth(addMonths(currentMonth, 1))} aria-label="Sonraki ay">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {/* Day headers */}
          <div className="grid grid-cols-7 gap-1 mb-1">
            {DAY_LABELS.map((d) => (
              <div key={d} className="text-center text-xs font-medium text-muted-foreground py-1">
                {d}
              </div>
            ))}
          </div>
          {/* Calendar grid */}
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: firstDayOffset }).map((_, i) => (
              <div key={`empty-${i}`} />
            ))}
            {days.map((day) => {
              const dateStr = format(day, "yyyy-MM-dd")
              const existing = availMap.get(dateStr)
              const selected = selectedDates.get(dateStr)
              const isPast = isBefore(day, startOfDay(new Date()))

              let bgClass = ""
              if (selected === "blocked") bgClass = "bg-red-100 border-red-400 text-red-800"
              else if (selected === "preferred") bgClass = "bg-green-100 border-green-400 text-green-800"
              else if (existing?.status === "blocked") bgClass = "bg-red-50 border-red-300 text-red-700"
              else if (existing?.status === "preferred") bgClass = "bg-green-50 border-green-300 text-green-700"

              return (
                <button
                  key={dateStr}
                  onClick={() => toggleDate(dateStr, day)}
                  disabled={isPast}
                  className={cn(
                    "relative flex h-10 items-center justify-center rounded-md border text-sm transition-colors",
                    "hover:bg-accent disabled:opacity-40 disabled:cursor-not-allowed",
                    isToday(day) && "font-bold ring-1 ring-primary",
                    bgClass
                  )}
                >
                  {format(day, "d")}
                  {existing && !selected && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        handleDeleteAvailability(existing.id)
                      }}
                      className="absolute -right-1 -top-1 rounded-full bg-destructive p-0.5 text-destructive-foreground opacity-0 hover:opacity-100 transition-opacity"
                      aria-label="Sil"
                    >
                      <Trash2 className="h-2.5 w-2.5" />
                    </button>
                  )}
                </button>
              )
            })}
          </div>
        </CardContent>
      </Card>

      {/* Legend & save */}
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <div className="h-4 w-4 rounded border border-red-400 bg-red-100" />
          <span className="text-sm">Müsait Değil</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="h-4 w-4 rounded border border-green-400 bg-green-100" />
          <span className="text-sm">Tercih</span>
        </div>
        <div className="ml-auto">
          <Button onClick={handleSave} disabled={selectedDates.size === 0 || saving}>
            {saving ? "Kaydediliyor..." : `Kaydet (${selectedDates.size} gün)`}
          </Button>
        </div>
      </div>
    </div>
  )
}
