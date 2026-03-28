"use client"

import { useMemo } from "react"
import { useDoctors, useSchedules, useAssignments, useHolidays } from "@/hooks/useApi"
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
import { BarChart3, AlertTriangle } from "lucide-react"
import { cn } from "@/lib/utils"
import { parseISO, getDay } from "date-fns"

function isWeekend(dateStr: string): boolean {
  const d = getDay(parseISO(dateStr))
  return d === 0 || d === 6
}

export default function FairnessPage() {
  const { data: doctors, isLoading: doctorsLoading } = useDoctors()
  const { data: schedules, isLoading: schedulesLoading } = useSchedules()
  const { data: holidays } = useHolidays()

  // Find the latest published schedule
  const latestPublished = useMemo(() => {
    if (!schedules) return null
    return schedules
      .filter((s) => s.status === "published")
      .sort((a, b) => b.month_start.localeCompare(a.month_start))[0] ?? null
  }, [schedules])

  const { data: assignments, isLoading: assignmentsLoading } = useAssignments(latestPublished?.id ?? null)

  const isLoading = doctorsLoading || schedulesLoading || assignmentsLoading

  // Compute per-doctor stats with weekend/holiday breakdown
  const holidayDates = useMemo(() => {
    const set = new Set<string>()
    holidays?.forEach((h) => set.add(h.date))
    return set
  }, [holidays])

  const stats = useMemo(() => {
    if (!doctors || !assignments) return []

    const doctorNames = new Map<string, string>()
    doctors.forEach((d) => doctorNames.set(d.id, d.name))

    const countMap = new Map<string, { total: number; weekend: number; holiday: number }>()
    assignments.forEach((a) => {
      const prev = countMap.get(a.doctor_id) ?? { total: 0, weekend: 0, holiday: 0 }
      prev.total++
      if (isWeekend(a.date)) prev.weekend++
      if (holidayDates.has(a.date)) prev.holiday++
      countMap.set(a.doctor_id, prev)
    })

    const entries = Array.from(countMap.entries()).map(([id, counts]) => ({
      id,
      name: doctorNames.get(id) ?? id.slice(0, 8),
      ...counts,
      unfavorable: counts.weekend + counts.holiday,
    }))

    entries.sort((a, b) => b.unfavorable - a.unfavorable)

    const avg = entries.length > 0 ? entries.reduce((s, e) => s + e.total, 0) / entries.length : 0
    const avgUnfav = entries.length > 0 ? entries.reduce((s, e) => s + e.unfavorable, 0) / entries.length : 0
    const maxTotal = entries.length > 0 ? Math.max(...entries.map((e) => e.total)) : 0

    return entries.map((e) => ({
      ...e,
      deviation: e.total - avg,
      unfavDeviation: e.unfavorable - avgUnfav,
      barWidth: maxTotal > 0 ? (e.total / maxTotal) * 100 : 0,
      avg,
      avgUnfav,
    }))
  }, [doctors, assignments, holidayDates])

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
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
                <CardTitle className="text-sm text-muted-foreground flex items-center gap-1">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                  Ort. Olumsuz Nöbet
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{stats[0]?.avgUnfav?.toFixed(1) ?? 0}</p>
                <p className="text-xs text-muted-foreground">Hafta sonu + tatil</p>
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

          {/* Unfavorable shifts breakdown */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                Olumsuz Nöbet Dağılımı
              </CardTitle>
              <p className="text-xs text-muted-foreground">Hafta sonu ve resmi tatil günlerindeki nöbet atamaları</p>
            </CardHeader>
            <CardContent className="space-y-2">
              {stats.map((s) => (
                <div key={s.id} className="flex items-center gap-3">
                  <span className="w-32 truncate text-sm">{s.name}</span>
                  <div className="flex-1 flex items-center gap-1">
                    {/* Weekend bar */}
                    <div className="flex-1 h-6 bg-muted rounded overflow-hidden relative flex">
                      <div
                        className="h-full bg-orange-400 transition-all"
                        style={{ width: `${s.total > 0 ? (s.weekend / s.total) * 100 : 0}%` }}
                        title={`Hafta sonu: ${s.weekend}`}
                      />
                      <div
                        className="h-full bg-red-400 transition-all"
                        style={{ width: `${s.total > 0 ? (s.holiday / s.total) * 100 : 0}%` }}
                        title={`Tatil: ${s.holiday}`}
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs tabular-nums">
                    <Badge variant="outline" className="border-orange-400 text-orange-700 w-10 justify-center">{s.weekend}</Badge>
                    <Badge variant="outline" className="border-red-400 text-red-700 w-10 justify-center">{s.holiday}</Badge>
                    <Badge
                      variant="outline"
                      className={cn(
                        "w-14 justify-center",
                        s.unfavDeviation > 1 && "border-red-500 text-red-700 font-bold",
                        s.unfavDeviation < -1 && "border-green-500 text-green-700",
                        Math.abs(s.unfavDeviation) <= 1 && "border-muted-foreground text-muted-foreground"
                      )}
                    >
                      {s.unfavDeviation > 0 ? "+" : ""}{s.unfavDeviation.toFixed(1)}
                    </Badge>
                  </div>
                </div>
              ))}
              <div className="flex items-center gap-3 pt-2 text-xs text-muted-foreground">
                <span className="w-32" />
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1"><span className="h-3 w-3 rounded-sm bg-orange-400" /> Hafta sonu</div>
                  <div className="flex items-center gap-1"><span className="h-3 w-3 rounded-sm bg-red-400" /> Resmi tatil</div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Overall distribution bar chart */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <BarChart3 className="h-4 w-4" />
                Toplam Nöbet Dağılımı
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
                  <span className="w-8 text-right text-sm font-medium">{s.total}</span>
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

          {/* Detailed table */}
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Doktor</TableHead>
                  <TableHead className="text-right">Toplam</TableHead>
                  <TableHead className="text-right">Hafta Sonu</TableHead>
                  <TableHead className="text-right">Tatil</TableHead>
                  <TableHead className="text-right">Olumsuz</TableHead>
                  <TableHead className="text-right">Sapma</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stats.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell className="text-right">{s.total}</TableCell>
                    <TableCell className="text-right">{s.weekend}</TableCell>
                    <TableCell className="text-right">{s.holiday}</TableCell>
                    <TableCell className={cn(
                      "text-right font-medium",
                      s.unfavDeviation > 1 && "text-red-600",
                      s.unfavDeviation < -1 && "text-green-600"
                    )}>
                      {s.unfavorable}
                    </TableCell>
                    <TableCell className={cn(
                      "text-right",
                      s.unfavDeviation > 1 && "text-red-600",
                      s.unfavDeviation < -1 && "text-green-600"
                    )}>
                      {s.unfavDeviation > 0 ? "+" : ""}{s.unfavDeviation.toFixed(1)}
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
