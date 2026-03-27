"use client"

import React, { useState } from "react"
import { useDoctors, createDoctor, updateDoctor } from "@/hooks/useApi"
import { useAuth } from "@/hooks/useAuth"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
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
import { Plus, Pencil } from "lucide-react"
import { toast } from "sonner"
import type { Doctor, DoctorCreate, DoctorUpdate } from "@/types/api"

export default function DoctorsPage() {
  const { data: doctors, isLoading } = useDoctors()
  const { role } = useAuth()
  const isAdmin = role === "admin"
  const [createOpen, setCreateOpen] = useState(false)
  const [editDoctor, setEditDoctor] = useState<Doctor | null>(null)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Doktorlar</h1>
          <p className="text-sm text-muted-foreground">Kadro yönetimi</p>
        </div>
        {isAdmin && (
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger className="inline-flex shrink-0 items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-xs hover:bg-primary/90">
              <Plus className="mr-2 h-4 w-4" />
              Doktor Ekle
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Yeni Doktor</DialogTitle>
              </DialogHeader>
              <DoctorForm
                onSubmit={async (data) => {
                  await createDoctor(data)
                  toast.success("Doktor eklendi")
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
                <TableHead>Ad</TableHead>
                <TableHead className="hidden sm:table-cell">Kıdem</TableHead>
                <TableHead className="hidden md:table-cell">Etiketler</TableHead>
                {isAdmin && <TableHead className="w-20">İşlem</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {doctors?.map((doc) => (
                <TableRow key={doc.id}>
                  <TableCell className="font-medium">{doc.name}</TableCell>
                  <TableCell className="hidden sm:table-cell">
                    {"seniority" in doc ? doc.seniority : "—"}
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <div className="flex gap-1 flex-wrap">
                      {doc.tags?.map((tag) => (
                        <Badge key={tag} variant="secondary" className="text-xs">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  {isAdmin && (
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setEditDoctor(doc as Doctor)}
                        aria-label={`${doc.name} düzenle`}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
              {doctors?.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground py-8">
                    Henüz doktor eklenmemiş
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={!!editDoctor} onOpenChange={(open) => !open && setEditDoctor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Doktor Düzenle</DialogTitle>
          </DialogHeader>
          {editDoctor && (
            <DoctorEditForm
              doctor={editDoctor}
              onSubmit={async (data) => {
                await updateDoctor(editDoctor.id, data)
                toast.success("Doktor güncellendi")
                setEditDoctor(null)
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function DoctorForm({ onSubmit }: { onSubmit: (data: DoctorCreate) => Promise<void> }) {
  const [loading, setLoading] = useState(false)
  const formRef = React.useRef<HTMLFormElement>(null)

  async function handleClick() {
    if (!formRef.current || loading) return
    setLoading(true)
    const fd = new FormData(formRef.current)
    try {
      await onSubmit({
        name: fd.get("name") as string,
        email: (fd.get("email") as string) || undefined,
        phone: (fd.get("phone") as string) || undefined,
        seniority: Number(fd.get("seniority")) || 0,
        tags: (fd.get("tags") as string)
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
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
        <Label htmlFor="name">Ad Soyad</Label>
        <Input id="name" name="name" required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="email">E-posta</Label>
        <Input id="email" name="email" type="email" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="phone">Telefon</Label>
        <Input id="phone" name="phone" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="seniority">Kıdem Yılı</Label>
        <Input id="seniority" name="seniority" type="number" defaultValue={0} min={0} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="tags">Etiketler (virgülle ayırın)</Label>
        <Input id="tags" name="tags" placeholder="kardiyoloji, yoğun bakım" />
      </div>
      <Button className="w-full" disabled={loading} onClick={handleClick}>
        {loading ? "Kaydediliyor..." : "Kaydet"}
      </Button>
    </form>
  )
}

function DoctorEditForm({
  doctor,
  onSubmit,
}: {
  doctor: Doctor
  onSubmit: (data: DoctorUpdate) => Promise<void>
}) {
  const [loading, setLoading] = useState(false)
  const formRef = React.useRef<HTMLFormElement>(null)

  async function handleClick() {
    if (!formRef.current || loading) return
    setLoading(true)
    const fd = new FormData(formRef.current)
    try {
      await onSubmit({
        name: fd.get("name") as string,
        phone: (fd.get("phone") as string) || undefined,
        seniority: Number(fd.get("seniority")) || 0,
        tags: (fd.get("tags") as string)
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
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
        <Label htmlFor="edit-name">Ad Soyad</Label>
        <Input id="edit-name" name="name" defaultValue={doctor.name} required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="edit-phone">Telefon</Label>
        <Input id="edit-phone" name="phone" defaultValue={doctor.phone ?? ""} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="edit-seniority">Kıdem Yılı</Label>
        <Input
          id="edit-seniority"
          name="seniority"
          type="number"
          defaultValue={doctor.seniority}
          min={0}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="edit-tags">Etiketler (virgülle ayırın)</Label>
        <Input
          id="edit-tags"
          name="tags"
          defaultValue={doctor.tags?.join(", ")}
        />
      </div>
      <Button className="w-full" disabled={loading} onClick={handleClick}>
        {loading ? "Kaydediliyor..." : "Güncelle"}
      </Button>
    </form>
  )
}
