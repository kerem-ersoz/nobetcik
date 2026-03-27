"use client"

import { useMemo } from "react"
import { useDoctors, useSchedules, useAssignments } from "@/hooks/useApi"
import { Skeleton } from "@/components/ui/skeleton"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { BarChart3 } from "lucide-react"
import { cn } from "@/lib/utils"

export default function FairnessPage() {
  const { data: doctors, isLoading: doctorsLoading } = useDoctors()
  const { data: schedules, isLoading: schedulesLoading } = useSchedules()

  // Find the latest published schedule
  const latestPublished = useMemo(() => {
    if (!schedules) return null
    return schedules
      .filter((s) => s.status === "published")
      .sort((a, b) => b.month_start.localeCompare(a.month_start))[0] ?? null
  }, [schedules])

  const { data: assignments, isLoading: assignmentsLoading } = useAssignments(latestPublished?.id ?? null)

  const isLoading = doctorsLoading || schedulesLoading || assignmentsLoading

  // Compute per-doctor stats
  const stats = useMemo(() => {
    if (!doctors || !assignments) return []

    const doctorNames = new Map<string, string>()
    doctors.forEach((d) => doctorNames.set(d.id, d.name))

    const countMap = new Map<string, number>()
    assignments.forEach((a) => {
      countMap.set(a.doctor_id, (countMap.get(a.doctor_id) ?? 0) + 1)
    })

    const entries = Array.from(countMap.entries()).map(([id, count]) => ({
      id,
      name: doctorNames.get(id) ?? id.slice(0, 8),
      count,
    }))

    entries.sort((a, b) => b.count - a.count)

    const avg = entries.length > 0 ? entries.reduce((s, e) => s + e.count, 0) / entries.length : 0
    const max = entries.length > 0 ? Math.max(...entries.map((e) => e.count)) : 0

    return entries.map((e) => ({
      ...e,
      deviation: e.count - avg,
      barWidth: max > 0 ? (e.count / max) * 100 : 0,
      avg,
    }))
  }, [doctors, assignments])

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  const avg = stats.length > 0 ? stats[0].avg : 0

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Adalet Panosu</h1>
        <p className="text-sm text-muted-foreground">
          {latestPublished
            ? "Son yayınlanan çizelgeye göre nöbet dağılımı"
            : "Henüz yayınlanmış çizelge yok"}
        </p>
      </div>

      {stats.length > 0 && (
        <>
          {/* Summary cards */}
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">Ortalama Nöbet</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{avg.toFixed(1)}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">Toplam Atama</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{assignments?.length ?? 0}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">Doktor Sayısı</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{stats.length}</p>
              </CardContent>
            </Card>
          </div>

          {/* Bar chart (simple CSS) */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <BarChart3 className="h-4 w-4" />
                Nöbet Dağılımı
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {stats.map((s) => (
                <div key={s.id} className="flex items-center gap-3">
                  <span className="w-32 truncate text-sm">{s.name}</span>
                  <div className="flex-1 h-6 bg-muted rounded overflow-hidden relative">
                    <div
                      className={cn(
                        "h-full rounded transition-all",
                        s.deviation > 1 ? "bg-red-400" : s.deviation < -1 ? "bg-amber-400" : "bg-green-400"
                      )}
                      style={{ width: `${s.barWidth}%` }}
                    />
                  </div>
                  <span className="w-8 text-right text-sm font-medium">{s.count}</span>
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-xs w-14 justify-center",
                      s.deviation > 1 && "border-red-400 text-red-700",
                      s.deviation < -1 && "border-amber-400 text-amber-700",
                      Math.abs(s.deviation) <= 1 && "border-green-400 text-green-700"
                    )}
                  >
                    {s.deviation > 0 ? "+" : ""}{s.deviation.toFixed(1)}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Table view */}
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Doktor</TableHead>
                  <TableHead className="text-right">Nöbet Sayısı</TableHead>
                  <TableHead className="text-right">Sapma</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stats.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell className="text-right">{s.count}</TableCell>
                    <TableCell className={cn(
                      "text-right",
                      s.deviation > 1 && "text-red-600",
                      s.deviation < -1 && "text-amber-600"
                    )}>
                      {s.deviation > 0 ? "+" : ""}{s.deviation.toFixed(1)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </div>
  )
}
