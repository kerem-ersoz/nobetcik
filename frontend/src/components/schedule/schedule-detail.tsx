"use client"

import { useMemo, useState } from "react"
import { useSchedule, useAssignments, useDoctors, useShiftTemplates, reoptimizeSchedule, publishSchedule, createAssignment, deleteAssignment } from "@/hooks/useApi"
import { useAuth } from "@/hooks/useAuth"
import { mutate } from "swr"

// Distinct colors per shift type name — add more as needed
const SHIFT_COLORS: Record<string, string> = {
  "Nöbet": "bg-blue-500 text-white",
  "Yoğun Bakım Nöbeti": "bg-rose-500 text-white",
  "Day Shift": "bg-amber-400 text-amber-900",
  "Night Shift": "bg-indigo-500 text-white",
  "Weekend Day": "bg-emerald-500 text-white",
}
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Lock, RefreshCw, Send, Loader2, ArrowLeft, Plus, X } from "lucide-react"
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
  // Cell editing state: { doctorId, dateStr } for the cell being edited
  const [editingCell, setEditingCell] = useState<{ doctorId: string; dateStr: string } | null>(null)
  const [selectedShiftType, setSelectedShiftType] = useState<string>("")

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

  async function handleRemoveAssignment(assignmentId: string) {
    try {
      await deleteAssignment(assignmentId, scheduleId)
      toast.success("Atama silindi")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Hata oluştu")
    }
  }

  async function handleAddAssignment(doctorId: string, dateStr: string, shiftTypeId: string) {
    try {
      await createAssignment(scheduleId, { doctor_id: doctorId, shift_template_id: shiftTypeId, date: dateStr })
      toast.success("Atama eklendi")
      setEditingCell(null)
      setSelectedShiftType("")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Hata oluştu")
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
          {/* Legend */}
          <div className="flex flex-wrap items-center gap-3 mb-3 text-xs">
            {Array.from(gridData.templateNames.values()).map((t) => (
              <div key={t.name} className="flex items-center gap-1.5">
                <span className={cn(
                  "inline-block h-3.5 w-3.5 rounded-sm",
                  SHIFT_COLORS[t.name] ?? "bg-slate-200"
                )} />
                <span className="text-muted-foreground">{t.name}</span>
              </div>
            ))}
            <div className="flex items-center gap-1.5">
              <span className="inline-block h-3.5 w-3.5 rounded-sm bg-muted" />
              <span className="text-muted-foreground">Boş</span>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b">
                  <th className="sticky left-0 z-10 bg-background px-3 py-2 text-left font-semibold min-w-[150px] border-r">
                    Doktor
                  </th>
                  {gridData.days.map((day) => {
                    const dayOfWeek = day.getDay()
                    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6
                    return (
                      <th
                        key={day.toISOString()}
                        className={cn(
                          "px-0.5 py-1.5 text-center min-w-[36px] font-medium",
                          isWeekend && "bg-red-50"
                        )}
                      >
                        <div className={cn("text-[10px] uppercase", isWeekend ? "text-red-500 font-bold" : "text-muted-foreground")}>
                          {format(day, "EEE", { locale: tr }).slice(0, 2)}
                        </div>
                        <div className={cn("text-sm", isWeekend && "text-red-600 font-bold")}>{format(day, "d")}</div>
                      </th>
                    )
                  })}
                  <th className="px-2 py-1.5 text-center min-w-[40px] font-semibold border-l">Σ</th>
                </tr>
              </thead>
              <tbody>
                {doctorIds.map((doctorId, rowIdx) => {
                  const doctorAssignments = gridData.byDoctor.get(doctorId) ?? []
                  const assignmentsByDate = new Map<string, Assignment>()
                  doctorAssignments.forEach((a) => assignmentsByDate.set(a.date, a))
                  return (
                    <tr key={doctorId} className={cn("border-b last:border-b-0", rowIdx % 2 === 0 ? "bg-background" : "bg-muted/30")}>
                      <td className="sticky left-0 z-10 px-3 py-1.5 font-medium border-r whitespace-nowrap" style={{ backgroundColor: "inherit" }}>
                        {gridData.doctorNames.get(doctorId)?.replace("Dr. ", "") ?? doctorId.slice(0, 8)}
                      </td>
                      {gridData.days.map((day) => {
                        const dateStr = format(day, "yyyy-MM-dd")
                        const assignment = assignmentsByDate.get(dateStr)
                        const dayOfWeek = day.getDay()
                        const isWeekend = dayOfWeek === 0 || dayOfWeek === 6
                        const isEditing = editingCell?.doctorId === doctorId && editingCell?.dateStr === dateStr

                        // Empty cell — click to add assignment (draft only)
                        if (!assignment) {
                          if (isEditing && canEdit) {
                            return (
                              <td key={dateStr} className={cn("px-0.5 py-1", isWeekend && "bg-red-50/50")}>
                                <select
                                  className="w-full h-6 text-[9px] rounded border bg-background px-0.5"
                                  value={selectedShiftType}
                                  onChange={(e) => {
                                    if (e.target.value) handleAddAssignment(doctorId, dateStr, e.target.value)
                                  }}
                                  autoFocus
                                  onBlur={() => { setEditingCell(null); setSelectedShiftType("") }}
                                >
                                  <option value="">Seç</option>
                                  {templates?.map((t) => (
                                    <option key={t.id} value={t.id}>{t.name.slice(0, 8)}</option>
                                  ))}
                                </select>
                              </td>
                            )
                          }
                          return (
                            <td
                              key={dateStr}
                              className={cn("px-0.5 py-1", isWeekend && "bg-red-50/50", canEdit && "cursor-pointer hover:bg-blue-50")}
                              onClick={() => canEdit && setEditingCell({ doctorId, dateStr })}
                            >
                              {canEdit && (
                                <div className="w-full h-6 rounded-sm border border-dashed border-transparent hover:border-blue-300 flex items-center justify-center opacity-0 hover:opacity-40 transition-opacity">
                                  <Plus className="h-3 w-3 text-blue-400" />
                                </div>
                              )}
                            </td>
                          )
                        }

                        // Assigned cell
                        const tmpl = gridData.templateNames.get(assignment.shift_template_id)
                        const isLocked = lockedAssignments.has(assignment.id)
                        const colorClass = SHIFT_COLORS[tmpl?.name ?? ""] ?? "bg-slate-200 text-slate-700"

                        return (
                          <td key={dateStr} className={cn("px-0.5 py-1 text-center group/cell relative", isWeekend && "bg-red-50/50")}>
                            <button
                              onClick={() => canEdit && toggleLock(assignment.id)}
                              disabled={!canEdit}
                              className={cn(
                                "w-full h-6 rounded-sm text-[10px] font-bold tracking-tight transition-all",
                                colorClass,
                                isLocked && "ring-2 ring-primary ring-offset-1",
                                canEdit && "cursor-pointer hover:brightness-90"
                              )}
                              title={`${gridData.doctorNames.get(doctorId)} — ${tmpl?.name} — ${dateStr}`}
                            >
                              {isLocked && <Lock className="inline mr-0.5 h-2.5 w-2.5" />}
                              {tmpl?.name === "Nöbet" ? "N" : tmpl?.name?.charAt(0) ?? "?"}
                            </button>
                            {canEdit && (
                              <button
                                onClick={(e) => { e.stopPropagation(); handleRemoveAssignment(assignment.id) }}
                                className="absolute -top-1 -right-1 h-3.5 w-3.5 rounded-full bg-destructive text-destructive-foreground opacity-0 group-hover/cell:opacity-100 transition-opacity flex items-center justify-center"
                                title="Atamayı sil"
                              >
                                <X className="h-2.5 w-2.5" />
                              </button>
                            )}
                          </td>
                        )
                      })}
                      <td className="px-2 py-1.5 text-center font-bold border-l tabular-nums">
                        {doctorAssignments.length}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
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
