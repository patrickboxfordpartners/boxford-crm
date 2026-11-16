"use client"

import { useState, useEffect } from "react"
import { MessageCircle, X, ExternalLink } from "lucide-react"
import { toast } from "sonner"
import { buildImessageHref, sanitizePhoneForSms } from "@/lib/imessage"

interface ImessageModalProps {
  open: boolean
  onClose: () => void
  contactId?: string | null
  contactName?: string | null
  companyName?: string | null
  initialPhone?: string | null
  initialMessage?: string | null
  workspace?: string | null
  onLogged?: () => void
}

export function ImessageModal({
  open,
  onClose,
  contactId,
  contactName,
  companyName,
  initialPhone,
  initialMessage,
  workspace,
  onLogged,
}: ImessageModalProps) {
  const [phone, setPhone] = useState(initialPhone ?? "")
  const [message, setMessage] = useState(initialMessage ?? "")
  const [logActivity, setLogActivity] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (open) {
      setPhone(initialPhone ?? "")
      setMessage(initialMessage ?? "")
    }
  }, [open, initialPhone, initialMessage])

  if (!open) return null

  const sanitizedPhone = sanitizePhoneForSms(phone)
  const href = buildImessageHref(phone, message)

  async function handleOpenMessages() {
    if (!href) {
      toast.error("Please enter a valid phone number (7–15 digits)")
      return
    }

    setSubmitting(true)
    try {
      // Launch native Messages app (iMessage / SMS)
      window.location.href = href

      if (logActivity && contactId) {
        const preview = message.trim()
          ? message.trim().slice(0, 140) + (message.trim().length > 140 ? "…" : "")
          : "Opened iMessage / SMS"
        const res = await fetch("/api/activities", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contact_id: contactId,
            type: "sms",
            description: `iMessage / SMS to ${sanitizedPhone}: ${preview}`,
            workspace: workspace ?? undefined,
          }),
        })
        if (!res.ok) {
          toast.warning("Opened Messages, but failed to log activity to CRM")
        } else {
          toast.success("Opened Messages & logged to timeline")
          onLogged?.()
        }
      } else {
        toast.success("Opened Messages")
      }
      onClose()
    } catch {
      toast.error("Failed to open Messages")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="imessage-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border/50">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-sky-500/15 text-sky-400 flex items-center justify-center">
              <MessageCircle className="h-4 w-4" />
            </div>
            <div>
              <h2 id="imessage-modal-title" className="text-base font-semibold">
                Send iMessage / SMS
              </h2>
              {(contactName || companyName) && (
                <p className="text-xs text-muted-foreground mt-0.5">
                  {[contactName, companyName].filter(Boolean).join(" · ")}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-secondary/50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div>
            <label htmlFor="imessage-phone" className="block text-sm font-medium mb-1.5">
              Phone Number
            </label>
            <input
              id="imessage-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+1 (603) 555-1234"
              className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
            <p className="text-xs text-muted-foreground mt-1">
              Opens your native Messages app on macOS / iOS (free, uses your Apple ID or carrier).
            </p>
          </div>

          <div>
            <label htmlFor="imessage-body" className="block text-sm font-medium mb-1.5">
              Message
            </label>
            <textarea
              id="imessage-body"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={
                contactName
                  ? `Hi ${contactName.split(" ")[0]}, ...`
                  : "Write your message..."
              }
              rows={4}
              className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none"
            />
          </div>

          {contactId && (
            <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
              <input
                type="checkbox"
                checked={logActivity}
                onChange={(e) => setLogActivity(e.target.checked)}
                className="rounded border-border"
              />
              Log this message to contact&apos;s activity timeline
            </label>
          )}
        </div>

        <div className="flex gap-3 px-6 pb-6">
          <button
            type="button"
            onClick={handleOpenMessages}
            disabled={submitting || !sanitizedPhone}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-sky-600 text-white text-sm font-medium hover:bg-sky-500 transition-colors disabled:opacity-50"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {submitting ? "Opening..." : "Open in Messages"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-border text-sm hover:bg-secondary/50 transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
