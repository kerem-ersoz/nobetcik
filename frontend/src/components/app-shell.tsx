"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  CalendarDays,
  Users,
  Clock,
  CalendarCheck,
  BarChart3,
  Settings,
  Menu,
  X,
  Stethoscope,
  CalendarPlus,
} from "lucide-react"
import { useState } from "react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "@/components/ui/sheet"
import { Separator } from "@/components/ui/separator"
import { useAuth } from "@/hooks/useAuth"

interface NavItem {
  href: string
  label: string
  icon: React.ReactNode
  roles?: string[]
}

const navItems: NavItem[] = [
  { href: "/schedules", label: "Çizelgeler", icon: <CalendarDays className="h-4 w-4" />, roles: ["admin", "scheduler", "doctor"] },
  { href: "/availability", label: "Uygunluk", icon: <CalendarCheck className="h-4 w-4" />, roles: ["admin", "scheduler", "doctor"] },
  { href: "/doctors", label: "Doktorlar", icon: <Users className="h-4 w-4" />, roles: ["admin", "scheduler"] },
  { href: "/shift-templates", label: "Nöbet Tipleri", icon: <Clock className="h-4 w-4" />, roles: ["admin"] },
  { href: "/holidays", label: "Tatiller", icon: <CalendarPlus className="h-4 w-4" />, roles: ["admin"] },
  { href: "/fairness", label: "Adalet", icon: <BarChart3 className="h-4 w-4" />, roles: ["admin", "scheduler"] },
  { href: "/invitations", label: "Davetler", icon: <Settings className="h-4 w-4" />, roles: ["admin"] },
]

function NavLinks({ onClick }: { onClick?: () => void }) {
  const pathname = usePathname()
  const { role } = useAuth()

  const visibleItems = navItems.filter(
    (item) => !item.roles || (role && item.roles.includes(role))
  )

  return (
    <nav className="flex flex-col gap-1">
      {visibleItems.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          onClick={onClick}
          className={cn(
            "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
            "hover:bg-accent hover:text-accent-foreground",
            pathname === item.href
              ? "bg-accent text-accent-foreground"
              : "text-muted-foreground"
          )}
        >
          {item.icon}
          {item.label}
        </Link>
      ))}
    </nav>
  )
}

function SidebarContent({ onNavClick }: { onNavClick?: () => void }) {
  const { user, logout, role } = useAuth()

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 px-4 py-4">
        <Stethoscope className="h-6 w-6 text-primary" />
        <span className="text-lg font-bold">Nobetçik</span>
      </div>
      <Separator />
      <div className="flex-1 overflow-y-auto px-3 py-4">
        <NavLinks onClick={onNavClick} />
      </div>
      <Separator />
      <div className="px-4 py-3">
        {user && (
          <div className="mb-2">
            <p className="text-sm font-medium truncate">{user.name || user.email}</p>
            <p className="text-xs text-muted-foreground capitalize">{role}</p>
          </div>
        )}
        <Button variant="outline" size="sm" className="w-full" onClick={logout}>
          Çıkış Yap
        </Button>
      </div>
    </div>
  )
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const { isAuthenticated, isLoading } = useAuth()

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    )
  }

  if (!isAuthenticated) {
    return <>{children}</>
  }

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <aside className="hidden md:flex md:w-60 md:flex-col md:border-r md:bg-sidebar">
        <SidebarContent />
      </aside>

      {/* Mobile header + sheet */}
      <div className="flex flex-1 flex-col">
        <header className="flex h-14 items-center gap-2 border-b px-4 md:hidden">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger className="inline-flex items-center justify-center rounded-md p-2 text-muted-foreground hover:bg-accent hover:text-accent-foreground" aria-label="Menüyü aç">
              <Menu className="h-5 w-5" />
            </SheetTrigger>
            <SheetContent side="left" className="w-60 p-0">
              <SheetTitle className="sr-only">Navigasyon</SheetTitle>
              <SidebarContent onNavClick={() => setOpen(false)} />
            </SheetContent>
          </Sheet>
          <div className="flex items-center gap-2">
            <Stethoscope className="h-5 w-5 text-primary" />
            <span className="font-bold">Nobetçik</span>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          {children}
        </main>
      </div>
    </div>
  )
}
