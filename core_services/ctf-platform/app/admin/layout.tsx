import type React from "react"
import type { Metadata } from "next"
export const metadata: Metadata = {
  title: "Admin Dashboard - A&D CTF Platform",
  description: "Admin control panel for the Attack And Defense CTF Platform",
}

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return <>{children}</>
}
