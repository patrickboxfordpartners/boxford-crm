import { sql } from '@/lib/db'

const POSTMARK_API_URL = 'https://api.postmarkapp.com/email'

interface EmailParams {
  to: string
  subject: string
  htmlBody: string
  textBody?: string
  from?: string
  replyTo?: string
  tag?: string
  trackOpens?: boolean
  trackLinks?: 'None' | 'HtmlAndText' | 'HtmlOnly' | 'TextOnly'
  /** If provided, the sent email is logged to email_threads for this contact */
  contactId?: string
  /** Extra Postmark headers, e.g. List-Unsubscribe */
  headers?: Array<{ Name: string; Value: string }>
  /** Postmark message stream; defaults to 'outbound' (transactional) */
  messageStream?: string
}

export async function sendEmail({
  to,
  subject,
  htmlBody,
  textBody,
  from = 'Patrick Mitchell <hello@boxfordpartners.com>',
  replyTo,
  tag,
  trackOpens = true,
  trackLinks = 'HtmlAndText',
  contactId,
  headers,
  messageStream = 'outbound',
}: EmailParams): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const POSTMARK_API_KEY = process.env.POSTMARK_API_KEY

  if (!POSTMARK_API_KEY) {
    console.error('[email] POSTMARK_API_KEY not configured')
    return { success: false, error: 'Email service not configured' }
  }

  try {
    const res = await fetch(POSTMARK_API_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Postmark-Server-Token': POSTMARK_API_KEY,
      },
      body: JSON.stringify({
        From: from,
        To: to,
        Subject: subject,
        HtmlBody: htmlBody,
        TextBody: textBody,
        ReplyTo: replyTo,
        Tag: tag,
        TrackOpens: trackOpens,
        TrackLinks: trackLinks,
        MessageStream: messageStream,
        ...(headers && headers.length > 0 ? { Headers: headers } : {}),
      }),
    })

    if (!res.ok) {
      const errorData = await res.json().catch(() => ({}))
      console.error('[email] Postmark error:', res.status, errorData)
      return {
        success: false,
        error: errorData.Message || `Postmark API error: ${res.status}`,
      }
    }

    const data = await res.json()
    const messageId = data.MessageID as string | undefined

    const fromEmail = from.match(/<([^>]+)>/) ? from.match(/<([^>]+)>/)![1].toLowerCase() : from.toLowerCase()
    const toEmail = to.toLowerCase().trim()

    // Mirror to mailboxford Sent folder (fire-and-forget)
    const mailboxfordUrl = process.env.MAILBOXFORD_SUPABASE_URL
    const mailboxfordKey = process.env.MAILBOXFORD_INTERNAL_API_KEY
    if (mailboxfordUrl && mailboxfordKey) {
      fetch(`${mailboxfordUrl}/functions/v1/internal-api`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Internal-Key': mailboxfordKey,
        },
        body: JSON.stringify({
          action: 'sync-email',
          senderEmail: fromEmail,
          senderName: from.match(/^([^<]+)</) ? from.match(/^([^<]+)</)![1].trim() : undefined,
          recipientEmail: toEmail,
          subject,
          body: htmlBody,
          folder: 'sent',
          messageId: messageId ?? undefined,
        }),
      }).catch(e => console.error('[email] mailboxford sync failed:', e))
    }

    // Track outbound in email_threads (fire-and-forget, non-blocking)
    sql`
      INSERT INTO email_threads (contact_id, message_id, direction, from_email, to_email, subject, body_text, tag)
      VALUES (
        ${contactId ?? null},
        ${messageId ?? null},
        'outbound',
        ${fromEmail},
        ${toEmail},
        ${subject},
        ${textBody?.slice(0, 2000) ?? null},
        ${tag ?? null}
      )
      ON CONFLICT (message_id) DO NOTHING
    `.catch(e => console.error('[email] Failed to log outbound thread:', e))

    return { success: true, messageId }
  } catch (error) {
    console.error('[email] Send failed:', error)
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to send email',
    }
  }
}

/**
 * Enhanced proposal email template with premium design
 */
export function buildProposalEmail(
  companyName: string,
  contactName: string,
  proposalUrl: string,
  customMessage?: string
): { html: string; text: string } {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
  <title>Your Proposal from Boxford Partners</title>
</head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Oxygen,Ubuntu,Cantarell,'Helvetica Neue',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background:#f3f4f6;padding:40px 16px;">
    <tr><td align="center">
      <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 6px -1px rgba(0,0,0,0.1),0 2px 4px -1px rgba(0,0,0,0.06);">

        <!-- Header with gradient -->
        <tr>
          <td style="background:linear-gradient(135deg,#1e40af 0%,#3b82f6 100%);padding:40px 32px;text-align:center;">
            <h1 style="margin:0;font-size:28px;font-weight:700;color:#ffffff;letter-spacing:-0.5px;">
              Your Custom Proposal
            </h1>
            <p style="margin:12px 0 0;font-size:15px;color:rgba(255,255,255,0.9);font-weight:500;">
              Boxford Partners • Digital Transformation
            </p>
          </td>
        </tr>

        <!-- Custom message (if provided) -->
        ${customMessage ? `
        <tr>
          <td style="padding:32px 32px 0;border-top:4px solid #3b82f6;">
            <div style="background:#eff6ff;border-left:4px solid #3b82f6;padding:16px 20px;border-radius:8px;">
              <p style="margin:0;font-size:15px;color:#1e40af;line-height:1.6;white-space:pre-line;font-weight:500;">
                ${customMessage}
              </p>
            </div>
          </td>
        </tr>` : '<tr><td style="padding-top:32px;"></td></tr>'}

        <!-- Main content -->
        <tr>
          <td style="padding:${customMessage ? '24px' : '32px'} 32px 32px;">
            <p style="margin:0 0 20px;font-size:16px;color:#111827;line-height:1.6;">
              Hi <strong style="color:#1e40af;">${contactName}</strong>,
            </p>
            <p style="margin:0 0 24px;font-size:15px;color:#374151;line-height:1.7;">
              I've prepared a comprehensive proposal for <strong>${companyName}</strong> that outlines how we can work together to transform your digital presence.
            </p>
            <p style="margin:0 0 32px;font-size:15px;color:#374151;line-height:1.7;">
              Your proposal includes:
            </p>

            <!-- Feature list -->
            <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin:0 0 32px;">
              <tr>
                <td style="padding:12px 0;">
                  <table cellpadding="0" cellspacing="0" role="presentation">
                    <tr>
                      <td style="padding-right:12px;vertical-align:top;">
                        <div style="width:24px;height:24px;background:#3b82f6;border-radius:50%;display:flex;align-items:center;justify-content:center;">
                          <span style="color:#ffffff;font-size:14px;font-weight:700;">✓</span>
                        </div>
                      </td>
                      <td style="vertical-align:top;">
                        <p style="margin:0;font-size:15px;color:#111827;font-weight:600;">Complete Digital Health Analysis</p>
                        <p style="margin:4px 0 0;font-size:14px;color:#6b7280;">Comprehensive assessment of your current website and digital presence</p>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
              <tr>
                <td style="padding:12px 0;">
                  <table cellpadding="0" cellspacing="0" role="presentation">
                    <tr>
                      <td style="padding-right:12px;vertical-align:top;">
                        <div style="width:24px;height:24px;background:#3b82f6;border-radius:50%;display:flex;align-items:center;justify-content:center;">
                          <span style="color:#ffffff;font-size:14px;font-weight:700;">✓</span>
                        </div>
                      </td>
                      <td style="vertical-align:top;">
                        <p style="margin:0;font-size:15px;color:#111827;font-weight:600;">Strategic Roadmap</p>
                        <p style="margin:4px 0 0;font-size:14px;color:#6b7280;">Phased approach with clear deliverables and timelines</p>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
              <tr>
                <td style="padding:12px 0;">
                  <table cellpadding="0" cellspacing="0" role="presentation">
                    <tr>
                      <td style="padding-right:12px;vertical-align:top;">
                        <div style="width:24px;height:24px;background:#3b82f6;border-radius:50%;display:flex;align-items:center;justify-content:center;">
                          <span style="color:#ffffff;font-size:14px;font-weight:700;">✓</span>
                        </div>
                      </td>
                      <td style="vertical-align:top;">
                        <p style="margin:0;font-size:15px;color:#111827;font-weight:600;">Flexible Investment Options</p>
                        <p style="margin:4px 0 0;font-size:14px;color:#6b7280;">Three tiers designed to match your goals and budget</p>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>

            <!-- CTA Button -->
            <table cellpadding="0" cellspacing="0" role="presentation" style="margin:0 0 32px;">
              <tr>
                <td style="background:#1e40af;border-radius:10px;text-align:center;">
                  <a href="${proposalUrl}" style="display:block;padding:16px 40px;font-size:16px;font-weight:600;color:#ffffff;text-decoration:none;letter-spacing:0.3px;">
                    View Your Proposal →
                  </a>
                </td>
              </tr>
            </table>

            <!-- Secondary info -->
            <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background:#f9fafb;border-radius:10px;padding:20px;margin:0 0 24px;">
              <tr>
                <td>
                  <p style="margin:0 0 8px;font-size:13px;font-weight:600;color:#374151;text-transform:uppercase;letter-spacing:0.5px;">What Happens Next?</p>
                  <p style="margin:0;font-size:14px;color:#6b7280;line-height:1.6;">
                    Review the proposal at your convenience. If you have questions or want to discuss any details, simply reply to this email or schedule a call. When you're ready to move forward, you can secure your spot with a 50% deposit directly from the proposal page.
                  </p>
                </td>
              </tr>
            </table>

            <p style="margin:0;font-size:15px;color:#374151;line-height:1.6;">
              Looking forward to working together.
            </p>
            <p style="margin:16px 0 0;font-size:15px;color:#111827;font-weight:600;">
              Patrick Mitchell<br>
              <span style="font-weight:400;color:#6b7280;font-size:14px;">Founder, Boxford Partners</span>
            </p>
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td style="padding:24px 32px;background:#f9fafb;border-top:1px solid #e5e7eb;">
            <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
              <tr>
                <td style="text-align:center;">
                  <p style="margin:0 0 8px;font-size:13px;font-weight:600;color:#374151;">Boxford Partners</p>
                  <p style="margin:0 0 12px;font-size:12px;color:#9ca3af;">
                    <a href="mailto:hello@boxfordpartners.com" style="color:#3b82f6;text-decoration:none;">hello@boxfordpartners.com</a>
                    &nbsp;•&nbsp;
                    <a href="https://boxfordpartners.com" style="color:#3b82f6;text-decoration:none;">boxfordpartners.com</a>
                  </p>
                  <p style="margin:0;font-size:11px;color:#9ca3af;">
                    This proposal is confidential and intended for ${companyName} only.<br>
                    Valid for 30 days from the date on the proposal.
                  </p>
                </td>
              </tr>
            </table>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`

  const text = `Hi ${contactName},

${customMessage ? customMessage + '\n\n' : ''}I've prepared a comprehensive proposal for ${companyName} that outlines how we can work together to transform your digital presence.

Your proposal includes:

✓ Complete Digital Health Analysis
  Comprehensive assessment of your current website and digital presence

✓ Strategic Roadmap
  Phased approach with clear deliverables and timelines

✓ Flexible Investment Options
  Three tiers designed to match your goals and budget

VIEW YOUR PROPOSAL:
${proposalUrl}

WHAT HAPPENS NEXT?

Review the proposal at your convenience. If you have questions or want to discuss any details, simply reply to this email or schedule a call. When you're ready to move forward, you can secure your spot with a 50% deposit directly from the proposal page.

Looking forward to working together.

Patrick Mitchell
Founder, Boxford Partners
hello@boxfordpartners.com
boxfordpartners.com

---
This proposal is confidential and intended for ${companyName} only.
Valid for 30 days from the date on the proposal.`

  return { html, text }
}
