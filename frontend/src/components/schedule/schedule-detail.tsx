"use client"

import { useMemo, useState } from "react"
import { useSchedule, useAssignments, useDoctors, useShiftTemplates, reoptimizeSchedule, publishSchedule } from "@/hooks/useApi"
import { useAuth } from "@/hooks/useAuth"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Lock, RefreshCw, Send, Loader2, ArrowLeft } from "lucide-react"
import { toast } from "sonner"
import { format, parseISO, eachDayOfInterval, startOfMonth, endOfMonth } from "date-fns"
import { tr } from "date-fns/locale"
import { cn } from "@/lib/utils"
import type { Assignment } from "@/types/api"

export function ScheduleDetailView({ scheduleId, onBack }: { scheduleId: string; onBack: () => void }) {
  const { data: schedule, isLoading: scheduleLoading } = useSchedule(scheduleId)
  const { data: assignments, isLoading: assignmentsLoading } = useAssignments(scheduleId)
  const { data: doctors } = useDoctors()
  const { data: templates } = useShiftTemplates()
  const { role } = useAuth()
  const canEdit = (role === "admin" || role === "scheduler") && schedule?.status === "draft"

  const [lockedAssignments, setLockedAssignments] = useState<Set<string>>(new Set())
  const [reoptimizing, setReoptimizing] = useState(false)
  const [publishing, setPublishing] = useState(false)

  const isLoading = scheduleLoading || assignmentsLoading

  const gridData = useMemo(() => {
    if (!schedule || !assignments) return null

    const monthStart = parseISO(schedule.month_start)
    const days = eachDayOfInterval({ start: startOfMonth(monthStart), end: endOfMonth(monthStart) })

    const byDoctor = new Map<string, Assignment[]>()
    assignments.forEach((a) => {
      const existing = byDoctor.get(a.doctor_id) ?? []
      existing.push(a)
      byDoctor.set(a.doctor_id, existing)
    })

    const doctorNames = new Map<string, string>()
    doctors?.forEach((d) => doctorNames.set(d.id, d.name))

    const templateNames = new Map<string, { name: string; is_night: boolean }>()
    templates?.forEach((t) => templateNames.set(t.id, { name: t.name, is_night: t.is_night }))

    return { days, byDoctor, doctorNames, templateNames }
  }, [schedule, assignments, doctors, templates])

  function toggleLock(assignmentId: string) {
    setLockedAssignments((prev) => {
      const next = new Set(prev)
      if (next.has(assignmentId)) next.delete(assignmentId)
      else next.add(assignmentId)
      return next
    })
  }

  async function handleReoptimize() {
    if (lockedAssignments.size === 0) {
      toast.error("Kilitlenen atama yok — en az bir atamayı kilitleyin")
      return
    }
    setReoptimizing(true)
    try {
      await reoptimizeSchedule(scheduleId, { locked_assignments: Array.from(lockedAssignments) })
      toast.success("Yeniden optimize edildi")
      setLockedAssignments(new Set())
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Hata oluştu")
    } finally {
      setReoptimizing(false)
    }
  }

  async function handlePublish() {
    setPublishing(true)
    try {
      await publishSchedule(scheduleId)
      toast.success("Çizelge yayınlandı")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Hata oluştu")
    } finally {
      setPublishing(false)
    }
  }

  if (isLoading) {
    return <div className="space-y-4"><Skeleton className="h-8 w-64" /><Skeleton className="h-96 w-full" /></div>
  }
  if (!schedule || !gridData) {
    return <p className="text-muted-foreground">Çizelge bulunamadı</p>
  }

  const doctorIds = Array.from(gridData.byDoctor.keys()).sort((a, b) => {
    const nameA = gridData.doctorNames.get(a) ?? ""
    const nameB = gridData.doctorNames.get(b) ?? ""
    return nameA.localeCompare(nameB, "tr")
  })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={onBack} aria-label="Geri">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold">
              {format(parseISO(schedule.month_start), "MMMM yyyy", { locale: tr })}
            </h1>
            <div className="flex items-center gap-2 mt-1">
              <Badge variant={schedule.status === "published" ? "default" : "secondary"}>
                {schedule.status === "published" ? "Yayında" : "Taslak"}
              </Badge>
              {canEdit && lockedAssignments.size > 0 && (
                <span className="text-xs text-muted-foreground">{lockedAssignments.size} atama kilitli</span>
              )}
            </div>
          </div>
        </div>
        {canEdit && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={handleReoptimize} disabled={reoptimizing}>
              {reoptimizing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
              Yeniden Optimize Et
            </Button>
            <Button onClick={handlePublish} disabled={publishing}>
              {publishing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
              Yayınla
            </Button>
          </div>
        )}
      </div>

      <Tabs defaultValue="grid">
        <TabsList>
          <TabsTrigger value="grid">Tablo</TabsTrigger>
          <TabsTrigger value="list">Liste</TabsTrigger>
        </TabsList>

        <TabsContent value="grid">
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="sticky left-0 bg-background z-10 min-w-[140px]">Doktor</TableHead>
                  {gridData.days.map((day) => (
                    <TableHead key={day.toISOString()} className="text-center min-w-[44px] px-1">
                      <div className="text-xs">{format(day, "EEE", { locale: tr })}</div>
                      <div className="text-sm font-medium">{format(day, "d")}</div>
                    </TableHead>
                  ))}
                  <TableHead className="text-center min-w-[48px]">Toplam</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {doctorIds.map((doctorId) => {
                  const doctorAssignments = gridData.byDoctor.get(doctorId) ?? []
                  const assignmentsByDate = new Map<string, Assignment>()
                  doctorAssignments.forEach((a) => assignmentsByDate.set(a.date, a))
                  return (
                    <TableRow key={doctorId}>
                      <TableCell className="sticky left-0 bg-background z-10 font-medium text-sm">
                        {gridData.doctorNames.get(doctorId) ?? doctorId.slice(0, 8)}
                      </TableCell>
                      {gridData.days.map((day) => {
                        const dateStr = format(day, "yyyy-MM-dd")
                        const assignment = assignmentsByDate.get(dateStr)
                        if (!assignment) return <TableCell key={dateStr} className="text-center px-1" />
                        const tmpl = gridData.templateNames.get(assignment.shift_template_id)
                        const isLocked = lockedAssignments.has(assignment.id)
                        return (
                          <TableCell key={dateStr} className="text-center px-1">
                            <button
                              onClick={() => canEdit && toggleLock(assignment.id)}
                              disabled={!canEdit}
                              className={cn(
                                "inline-flex items-center justify-center rounded px-1 py-0.5 text-[10px] font-medium transition-colors",
                                tmpl?.is_night ? "bg-indigo-100 text-indigo-800" : "bg-amber-100 text-amber-800",
                                isLocked && "ring-2 ring-primary",
                                canEdit && "cursor-pointer hover:opacity-80"
                              )}
                            >
                              {isLocked && <Lock className="mr-0.5 h-2.5 w-2.5" />}
                              {tmpl?.name?.slice(0, 3) ?? "?"}
                            </button>
                          </TableCell>
                        )
                      })}
                      <TableCell className="text-center font-medium">{doctorAssignments.length}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="list">
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  {canEdit && <TableHead className="w-10">Kilitle</TableHead>}
                  <TableHead>Tarih</TableHead>
                  <TableHead>Doktor</TableHead>
                  <TableHead>Nöbet Tipi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assignments?.slice().sort((a, b) => a.date.localeCompare(b.date)).map((a) => {
                  const tmpl = gridData.templateNames.get(a.shift_template_id)
                  return (
                    <TableRow key={a.id}>
                      {canEdit && (
                        <TableCell>
                          <Checkbox checked={lockedAssignments.has(a.id)} onCheckedChange={() => toggleLock(a.id)} aria-label="Kilitle" />
                        </TableCell>
                      )}
                      <TableCell className="font-medium">{format(parseISO(a.date), "d MMM EEE", { locale: tr })}</TableCell>
                      <TableCell>{gridData.doctorNames.get(a.doctor_id) ?? a.doctor_display_name ?? a.doctor_id.slice(0, 8)}</TableCell>
                      <TableCell><Badge variant={tmpl?.is_night ? "default" : "secondary"}>{tmpl?.name ?? "?"}</Badge></TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
