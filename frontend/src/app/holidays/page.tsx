"use client"

import React, { useState } from "react"
import { useHolidays, createHoliday, deleteHoliday } from "@/hooks/useApi"
import { useAuth } from "@/hooks/useAuth"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { format, parseISO } from "date-fns"
import { tr } from "date-fns/locale"
import type { HolidayCreate } from "@/types/api"

export default function HolidaysPage() {
  const { data: holidays, isLoading } = useHolidays()
  const { role } = useAuth()
  const isAdmin = role === "admin"
  const [createOpen, setCreateOpen] = useState(false)

  async function handleDelete(id: string) {
    try {
      await deleteHoliday(id)
      toast.success("Tatil silindi")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Hata oluştu")
    }
  }

  const sorted = holidays?.slice().sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  )

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Tatiller</h1>
          <p className="text-sm text-muted-foreground">Resmi tatil takvimi</p>
        </div>
        {isAdmin && (
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger className="inline-flex shrink-0 items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-xs hover:bg-primary/90">
              <Plus className="mr-2 h-4 w-4" />
              Tatil Ekle
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Yeni Tatil</DialogTitle>
              </DialogHeader>
              <HolidayForm
                onSubmit={async (data) => {
                  await createHoliday(data)
                  toast.success("Tatil eklendi")
                  setCreateOpen(false)
                }}
              />
            </DialogContent>
          </Dialog>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : (
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tarih</TableHead>
                <TableHead>Ad</TableHead>
                <TableHead className="hidden sm:table-cell">Açıklama</TableHead>
                {isAdmin && <TableHead className="w-20">İşlem</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted?.map((h) => (
                <TableRow key={h.id}>
                  <TableCell className="font-medium">
                    {format(parseISO(h.date), "d MMMM yyyy", { locale: tr })}
                  </TableCell>
                  <TableCell>{h.name}</TableCell>
                  <TableCell className="hidden sm:table-cell text-muted-foreground">
                    {h.description || "—"}
                  </TableCell>
                  {isAdmin && (
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive"
                        onClick={() => handleDelete(h.id)}
                        aria-label={`${h.name} sil`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
              {sorted?.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground py-8">
                    Henüz tatil eklenmemiş
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}

function HolidayForm({ onSubmit }: { onSubmit: (data: HolidayCreate) => Promise<void> }) {
  const [loading, setLoading] = useState(false)
  const formRef = React.useRef<HTMLFormElement>(null)

  async function handleClick() {
    if (!formRef.current || loading) return
    setLoading(true)
    const fd = new FormData(formRef.current)
    try {
      await onSubmit({
        date: fd.get("date") as string,
        name: fd.get("name") as string,
        description: (fd.get("description") as string) || undefined,
      })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Hata oluştu")
    } finally {
      setLoading(false)
    }
  }

  return (
    <form ref={formRef} className="space-y-4" onSubmit={(e) => e.preventDefault()}>
      <div className="space-y-2">
        <Label htmlFor="date">Tarih</Label>
        <Input id="date" name="date" type="date" required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="name">Ad</Label>
        <Input id="name" name="name" required placeholder="29 Ekim Cumhuriyet Bayramı" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="description">Açıklama</Label>
        <Input id="description" name="description" />
      </div>
      <Button className="w-full" disabled={loading} onClick={handleClick}>
        {loading ? "Kaydediliyor..." : "Kaydet"}
      </Button>
    </form>
  )
}
