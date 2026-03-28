"use client"

import { useState } from "react"
import { useSchedules, generateSchedule, publishSchedule, deleteSchedule } from "@/hooks/useApi"
import { useAuth } from "@/hooks/useAuth"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Plus, Eye, Send, Loader2, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { format, parseISO } from "date-fns"
import { tr } from "date-fns/locale"
import { useSolverProgress } from "@/hooks/useSolverProgress"
import { ScheduleDetailView } from "@/components/schedule/schedule-detail"
import type { ScheduleStatus } from "@/types/api"

export default function SchedulesPage() {
  const { data: schedules, isLoading } = useSchedules()
  const { role } = useAuth()
  const canGenerate = role === "admin" || role === "scheduler"
  const [generateOpen, setGenerateOpen] = useState(false)
  const [selectedScheduleId, setSelectedScheduleId] = useState<string | null>(null)

  // Show detail view if a schedule is selected
  if (selectedScheduleId) {
    return <ScheduleDetailView scheduleId={selectedScheduleId} onBack={() => setSelectedScheduleId(null)} />
  }

  const sorted = schedules?.slice().sort(
    (a, b) => new Date(b.month_start).getTime() - new Date(a.month_start).getTime()
  )

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Çizelgeler</h1>
          <p className="text-sm text-muted-foreground">Nöbet çizelgeleri</p>
        </div>
        {canGenerate && (
          <Dialog open={generateOpen} onOpenChange={setGenerateOpen}>
            <DialogTrigger className="inline-flex shrink-0 items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-xs hover:bg-primary/90">
              <Plus className="mr-2 h-4 w-4" />
              Çizelge Oluştur
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Yeni Çizelge Oluştur</DialogTitle>
              </DialogHeader>
              <GenerateForm onClose={() => setGenerateOpen(false)} />
            </DialogContent>
          </Dialog>
        )}
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {sorted?.map((s) => (
            <ScheduleCard key={s.id} schedule={s} canPublish={canGenerate} onView={() => setSelectedScheduleId(s.id)} />
          ))}
          {sorted?.length === 0 && (
            <p className="col-span-full text-center text-muted-foreground py-8">
              Henüz çizelge oluşturulmamış
            </p>
          )}
        </div>
      )}
    </div>
  )
}

function ScheduleCard({ schedule, canPublish, onView }: { schedule: { id: string; month_start: string; status: ScheduleStatus; created_at: string }; canPublish: boolean; onView: () => void }) {
  const [publishing, setPublishing] = useState(false)
  const [deleting, setDeleting] = useState(false)

  async function handlePublish() {
    setPublishing(true)
    try {
      await publishSchedule(schedule.id)
      toast.success("Çizelge yayınlandı")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Hata oluştu")
    } finally {
      setPublishing(false)
    }
  }

  async function handleDelete() {
    setDeleting(true)
    try {
      await deleteSchedule(schedule.id)
      toast.success("Çizelge silindi")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Hata oluştu")
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">
            {format(parseISO(schedule.month_start), "MMMM yyyy", { locale: tr })}
          </CardTitle>
          <div className="flex items-center gap-2">
            <StatusBadge status={schedule.status} />
            {canPublish && (
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-destructive"
                onClick={handleDelete}
                disabled={deleting}
                aria-label="Sil"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          Oluşturulma: {format(parseISO(schedule.created_at), "d MMM yyyy HH:mm", { locale: tr })}
        </p>
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" size="sm" onClick={onView}>
            <Eye className="mr-2 h-3.5 w-3.5" />
            Görüntüle
          </Button>
          {canPublish && schedule.status === "draft" && (
            <Button size="sm" onClick={handlePublish} disabled={publishing}>
              {publishing ? (
                <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="mr-2 h-3.5 w-3.5" />
              )}
              Yayınla
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

function StatusBadge({ status }: { status: ScheduleStatus }) {
  if (status === "published") {
    return <Badge className="bg-green-100 text-green-800">Yayında</Badge>
  }
  return <Badge variant="secondary">Taslak</Badge>
}

function GenerateForm({ onClose }: { onClose: () => void }) {
  const [loading, setLoading] = useState(false)
  const [monthStart, setMonthStart] = useState(() => {
    const nextMonth = new Date()
    nextMonth.setMonth(nextMonth.getMonth() + 1)
    nextMonth.setDate(1)
    return nextMonth.toISOString().slice(0, 10)
  })
  const [scheduleId, setScheduleId] = useState<string | null>(null)
  const { latest, isDone, connect } = useSolverProgress()

  async function handleGenerate() {
    if (!monthStart || loading) return
    setLoading(true)
    try {
      const result = await generateSchedule({ month_start: monthStart })
      setScheduleId(result.schedule.id)
      connect(result.schedule.id)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Hata oluştu")
      setLoading(false)
    }
  }

  if (scheduleId) {
    return (
      <div className="space-y-4">
        <div className="text-center">
          {!isDone && <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />}
          <p className="mt-2 text-sm font-medium">
            {latest?.stage === "queued" && "Sırada bekleniyor..."}
            {latest?.stage === "solving" && "Çözülüyor..."}
            {latest?.stage === "complete" && "Tamamlandı!"}
            {latest?.stage === "failed" && "Çizelge oluşturulamadı"}
          </p>
        </div>
        {latest?.stage === "failed" && latest.diagnostics && latest.diagnostics.length > 0 && (
          <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm space-y-1">
            <p className="font-medium text-red-800">Olası nedenler:</p>
            <ul className="list-disc pl-5 text-red-700 space-y-0.5">
              {latest.diagnostics.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          </div>
        )}
        {isDone && (
          <div className="flex gap-2 justify-center">
            {latest?.stage === "complete" && (
              <Button onClick={onClose}>Çizelgeyi Görüntüle</Button>
            )}
            <Button variant="outline" onClick={onClose}>
              Kapat
            </Button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="month_start">Ay Başlangıcı</Label>
        <Input
          id="month_start"
          name="month_start"
          type="date"
          value={monthStart}
          onChange={(e) => setMonthStart(e.target.value)}
        />
        <p className="text-xs text-muted-foreground">Ayın ilk gününü seçin (örn. 2026-04-01)</p>
      </div>
      <Button className="w-full" disabled={loading} onClick={handleGenerate}>
        {loading ? "Başlatılıyor..." : "Çizelge Oluştur"}
      </Button>
    </div>
  )
}
