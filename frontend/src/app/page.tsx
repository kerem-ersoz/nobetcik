"use client"

import { useAuth } from "@/hooks/useAuth"
import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Stethoscope } from "lucide-react"

export default function Home() {
  const { isAuthenticated, login } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (isAuthenticated) {
      router.replace("/schedules")
    }
  }, [isAuthenticated, router])

  if (isAuthenticated) return null

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-8">
      <Card className="w-full max-w-sm">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
            <Stethoscope className="h-6 w-6 text-primary" />
          </div>
          <CardTitle className="text-2xl">Nobetçik</CardTitle>
          <CardDescription>Adil, otomatik hastane nöbet çizelgeleme</CardDescription>
        </CardHeader>
        <CardContent>
          <Button className="w-full" onClick={login}>
            Giriş Yap
          </Button>
        </CardContent>
      </Card>
    </main>
  )
}
