"use client"

import { Phone, Mail, Calendar, FileText, Zap, Settings } from "lucide-react"

type ActivityIconType = 'call' | 'email' | 'meeting' | 'note' | 'gravitas' | 'system'

export const ACTIVITY_ICONS: Record<ActivityIconType, React.ElementType> = {
  call:     Phone,
  email:    Mail,
  meeting:  Calendar,
  note:     FileText,
  gravitas: Zap,
  system:   Settings,
}

export function ActivityIcon({ type }: { type: string }) {
  const Icon = ACTIVITY_ICONS[type as ActivityIconType] ?? FileText
  return <Icon className="h-3.5 w-3.5 shrink-0" />
}
