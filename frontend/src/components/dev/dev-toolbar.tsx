"use client"

import { useDevAuth } from "@/hooks/useDevAuth"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { Bug } from "lucide-react"
import { useState } from "react"

export function DevToolbar() {
  const { isDevMode, currentUser, setCurrentUser, devUsers } = useDevAuth()
  const [collapsed, setCollapsed] = useState(false)

  if (!isDevMode) return null

  if (collapsed) {
    return (
      <div className="fixed bottom-4 right-4 z-50">
        <Button
          size="icon"
          variant="outline"
          className="h-10 w-10 rounded-full border-amber-500 bg-amber-50 hover:bg-amber-100"
          onClick={() => setCollapsed(false)}
          aria-label="Dev araç çubuğunu aç"
        >
          <Bug className="h-4 w-4 text-amber-700" />
        </Button>
      </div>
    )
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-lg border border-amber-500 bg-amber-50 p-2 shadow-lg">
      <Bug className="h-4 w-4 text-amber-700 shrink-0" />
      <Select
        value={currentUser?.sub ?? ""}
        onValueChange={(sub) => {
          const user = devUsers.find((u) => u.sub === sub)
          if (user) setCurrentUser(user)
        }}
      >
        <SelectTrigger className="h-8 w-52 text-xs bg-white">
          <SelectValue placeholder="Kullanıcı seç" />
        </SelectTrigger>
        <SelectContent>
          {devUsers.map((u) => (
            <SelectItem key={u.sub} value={u.sub} className="text-xs">
              <span>{u.name}</span>
              <Badge variant="outline" className="ml-2 text-[10px]">
                {u.role}
              </Badge>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {currentUser && (
        <Badge variant="secondary" className="text-xs shrink-0">
          {currentUser.org_id}
        </Badge>
      )}
      <Button
        size="icon"
        variant="ghost"
        className="h-6 w-6 shrink-0"
        onClick={() => setCollapsed(true)}
        aria-label="Dev araç çubuğunu kapat"
      >
        ×
      </Button>
    </div>
  )
}
