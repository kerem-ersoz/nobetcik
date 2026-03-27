"use client"

import React, { useState } from "react"
import { useInvitations, createInvitation } from "@/hooks/useApi"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Plus } from "lucide-react"
import { toast } from "sonner"
import { format, parseISO } from "date-fns"
import { tr } from "date-fns/locale"
import type { UserRole, InvitationStatus } from "@/types/api"

export default function InvitationsPage() {
  const { data: invitations, isLoading } = useInvitations()
  const [createOpen, setCreateOpen] = useState(false)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Davetler</h1>
          <p className="text-sm text-muted-foreground">Kullanıcı davetleri yönetimi</p>
        </div>
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger className="inline-flex shrink-0 items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-xs hover:bg-primary/90">
            <Plus className="mr-2 h-4 w-4" />
            Davet Gönder
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Yeni Davet</DialogTitle>
            </DialogHeader>
            <InvitationForm
              onSubmit={async (data) => {
                await createInvitation(data)
                toast.success("Davet gönderildi")
                setCreateOpen(false)
              }}
            />
          </DialogContent>
        </Dialog>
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
                <TableHead>E-posta</TableHead>
                <TableHead>Rol</TableHead>
                <TableHead>Durum</TableHead>
                <TableHead className="hidden sm:table-cell">Tarih</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invitations?.map((inv) => (
                <TableRow key={inv.id}>
                  <TableCell className="font-medium">{inv.email}</TableCell>
                  <TableCell>
                    <RoleBadge role={inv.role} />
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={inv.status} />
                  </TableCell>
                  <TableCell className="hidden sm:table-cell text-muted-foreground">
                    {format(parseISO(inv.created_at), "d MMM yyyy", { locale: tr })}
                  </TableCell>
                </TableRow>
              ))}
              {invitations?.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground py-8">
                    Henüz davet gönderilmemiş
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

function RoleBadge({ role }: { role: UserRole }) {
  const labels: Record<UserRole, string> = { admin: "Yönetici", scheduler: "Planlayıcı", doctor: "Doktor" }
  return <Badge variant="outline">{labels[role]}</Badge>
}

function StatusBadge({ status }: { status: InvitationStatus }) {
  if (status === "accepted") return <Badge className="bg-green-100 text-green-800">Kabul Edildi</Badge>
  if (status === "expired") return <Badge variant="destructive">Süresi Doldu</Badge>
  return <Badge variant="secondary">Bekliyor</Badge>
}

function InvitationForm({ onSubmit }: { onSubmit: (data: { email: string; role: UserRole }) => Promise<void> }) {
  const [loading, setLoading] = useState(false)
  const [role, setRole] = useState<UserRole>("doctor")
  const formRef = React.useRef<HTMLFormElement>(null)

  async function handleClick() {
    if (!formRef.current || loading) return
    setLoading(true)
    const fd = new FormData(formRef.current)
    try {
      await onSubmit({
        email: fd.get("email") as string,
        role,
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
        <Label htmlFor="email">E-posta</Label>
        <Input id="email" name="email" type="email" required placeholder="doktor@example.com" />
      </div>
      <div className="space-y-2">
        <Label>Rol</Label>
        <Select value={role} onValueChange={(v) => setRole(v as UserRole)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="doctor">Doktor</SelectItem>
            <SelectItem value="scheduler">Planlayıcı</SelectItem>
            <SelectItem value="admin">Yönetici</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <Button className="w-full" disabled={loading} onClick={handleClick}>
        {loading ? "Gönderiliyor..." : "Davet Gönder"}
      </Button>
    </form>
  )
}
