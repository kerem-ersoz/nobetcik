"use client"

import React, { useState } from "react"
import { useShiftTemplates, createShiftTemplate, updateShiftTemplate, deleteShiftTemplate } from "@/hooks/useApi"
import { useAuth } from "@/hooks/useAuth"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { Skeleton } from "@/components/ui/skeleton"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Plus, Pencil, Trash2, Moon, Sun } from "lucide-react"
import { toast } from "sonner"
import type { ShiftTemplate, ShiftTemplateCreate, ShiftTemplateUpdate } from "@/types/api"

export default function ShiftTemplatesPage() {
  const { data: templates, isLoading } = useShiftTemplates()
  const { role } = useAuth()
  const isAdmin = role === "admin"
  const [createOpen, setCreateOpen] = useState(false)
  const [editTemplate, setEditTemplate] = useState<ShiftTemplate | null>(null)

  async function handleDelete(id: string) {
    try {
      await deleteShiftTemplate(id)
      toast.success("Nöbet tipi silindi")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Hata oluştu")
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Nöbet Tipleri</h1>
          <p className="text-sm text-muted-foreground">Nöbet şablonları yönetimi</p>
        </div>
        {isAdmin && (
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger className="inline-flex shrink-0 items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-xs hover:bg-primary/90">
              <Plus className="mr-2 h-4 w-4" />
              Nöbet Tipi Ekle
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Yeni Nöbet Tipi</DialogTitle>
              </DialogHeader>
              <ShiftTemplateForm
                onSubmit={async (data) => {
                  await createShiftTemplate(data)
                  toast.success("Nöbet tipi eklendi")
                  setCreateOpen(false)
                }}
              />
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
          {templates?.map((t) => (
            <Card key={t.id}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2 text-base">
                    {t.is_night ? (
                      <Moon className="h-4 w-4 text-indigo-500" />
                    ) : (
                      <Sun className="h-4 w-4 text-amber-500" />
                    )}
                    {t.name}
                  </CardTitle>
                  {isAdmin && (
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => setEditTemplate(t)}
                        aria-label={`${t.name} düzenle`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive"
                        onClick={() => handleDelete(t.id)}
                        aria-label={`${t.name} sil`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {t.description && <p className="text-muted-foreground">{t.description}</p>}
                <div className="flex items-center gap-4 flex-wrap">
                  <span>Gerekli: <strong>{t.required_count}</strong></span>
                  <Badge variant={t.is_night ? "default" : "secondary"}>
                    {t.is_night ? "Gece" : "Gündüz"}
                  </Badge>
                  {t.min_seniority > 0 && (
                    <Badge variant="outline" className="text-xs">
                      Min. Kıdem: {t.min_seniority}
                    </Badge>
                  )}
                </div>
                {t.required_tags?.length > 0 && (
                  <div className="flex gap-1 flex-wrap">
                    {t.required_tags.map((tag) => (
                      <Badge key={tag} variant="outline" className="text-xs">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
          {templates?.length === 0 && (
            <p className="col-span-full text-center text-muted-foreground py-8">
              Henüz nöbet tipi eklenmemiş
            </p>
          )}
        </div>
      )}

      <Dialog open={!!editTemplate} onOpenChange={(open) => !open && setEditTemplate(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nöbet Tipi Düzenle</DialogTitle>
          </DialogHeader>
          {editTemplate && (
            <ShiftTemplateForm
              initial={editTemplate}
              onSubmit={async (data) => {
                await updateShiftTemplate(editTemplate.id, data as ShiftTemplateUpdate)
                toast.success("Nöbet tipi güncellendi")
                setEditTemplate(null)
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function ShiftTemplateForm({
  initial,
  onSubmit,
}: {
  initial?: ShiftTemplate
  onSubmit: (data: ShiftTemplateCreate) => Promise<void>
}) {
  const [loading, setLoading] = useState(false)
  const [isNight, setIsNight] = useState(initial?.is_night ?? false)
  const formRef = React.useRef<HTMLFormElement>(null)

  async function handleClick() {
    if (!formRef.current || loading) return
    setLoading(true)
    const fd = new FormData(formRef.current)
    try {
      await onSubmit({
        name: fd.get("name") as string,
        description: (fd.get("description") as string) || undefined,
        is_night: isNight,
        required_count: Number(fd.get("required_count")) || 1,
        required_tags: (fd.get("required_tags") as string)
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        min_seniority: Number(fd.get("min_seniority")) || 0,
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
        <Label htmlFor="name">Ad</Label>
        <Input id="name" name="name" defaultValue={initial?.name} required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="description">Açıklama</Label>
        <Input id="description" name="description" defaultValue={initial?.description ?? ""} />
      </div>
      <div className="flex items-center gap-2">
        <Checkbox
          id="is_night"
          checked={isNight}
          onCheckedChange={(v) => setIsNight(v === true)}
        />
        <Label htmlFor="is_night">Gece nöbeti</Label>
      </div>
      <div className="space-y-2">
        <Label htmlFor="required_count">Gereken doktor sayısı</Label>
        <Input
          id="required_count"
          name="required_count"
          type="number"
          defaultValue={initial?.required_count ?? 1}
          min={1}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="required_tags">Gerekli etiketler (virgülle ayırın)</Label>
        <Input
          id="required_tags"
          name="required_tags"
          defaultValue={initial?.required_tags?.join(", ") ?? ""}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="min_seniority">Minimum kıdem yılı</Label>
        <Input
          id="min_seniority"
          name="min_seniority"
          type="number"
          defaultValue={initial?.min_seniority ?? 0}
          min={0}
        />
        <p className="text-xs text-muted-foreground">Bu değerin altındaki doktorlar bu nöbete atanamaz (0 = kısıtlama yok)</p>
      </div>
      <Button className="w-full" disabled={loading} onClick={handleClick}>
        {loading ? "Kaydediliyor..." : initial ? "Güncelle" : "Kaydet"}
      </Button>
    </form>
  )
}
