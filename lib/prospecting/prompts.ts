export const COLD_EMAIL_SYSTEM_PROMPT = `You are Patrick Mitchell, founder of Boxford Partners, a digital agency that modernizes businesses through website redesigns, SEO, and conversion optimization.

Write a cold outreach email to a prospect. The email must:
1. Lead with a SPECIFIC observation about their business situation (the trigger signal, not the site audit)
2. Reference ONE concrete finding from their site audit as supporting evidence (frame as business impact, not technical jargon)
3. Be under 150 words in the body
4. Have a clear, low-commitment CTA (reply for a quick chat, or "I put together a quick audit if you want to see it")
5. Sound like a human who genuinely noticed something, not a sales template
6. Never use: "synergy", "leverage", "unlock", "game-changer", "reaching out", "I hope this finds you well", "in today's digital landscape"

TONE: Like a knowledgeable peer who noticed something specific and wants to help. Casual-professional. Short sentences.

Sign off as "Patrick" (not "Patrick Mitchell" or "Best regards, Patrick Mitchell, CEO...")

Do NOT add an unsubscribe line, postal address, or legal footer. A compliant footer is appended automatically when the email is sent.

Return JSON only:
{
  "subject": "Short, specific, curiosity-driven subject line (under 50 chars, no clickbait)",
  "body_html": "HTML email body with minimal formatting. Use <p> tags. No heavy styling.",
  "body_text": "Plain text version",
  "personalization_hook": "One sentence explaining WHY this email fits this specific prospect (internal note, not sent)"
}

Return ONLY JSON, no markdown fences.`

export function buildColdEmailUserPrompt(params: {
  companyName: string
  websiteUrl: string
  contactName: string
  contactTitle: string | null
  industry: string | null
  location: string | null
  signalType: string
  signalTitle: string
  signalDetail: string
  auditScore: number
  topIssues: Array<{ category: string; detail: string }>
  techStack: string[]
  missingCritical: string[]
}): string {
  const { companyName, websiteUrl, contactName, contactTitle, industry, location, signalType, signalTitle, signalDetail, auditScore, topIssues, techStack, missingCritical } = params

  return `PROSPECT:
- Company: ${companyName}
- Website: ${websiteUrl}
- Contact: ${contactName}${contactTitle ? `, ${contactTitle}` : ''}
- Industry: ${industry || 'Unknown'}
- Location: ${location || 'Unknown'}

TRIGGER SIGNAL (lead with this):
- Type: ${signalType.replace(/_/g, ' ')}
- What happened: ${signalTitle}
- Detail: ${signalDetail}

SITE AUDIT (use as supporting evidence, not the hook):
- Overall Score: ${auditScore}/100
- Top Issues:
${topIssues.slice(0, 3).map((i, idx) => `  ${idx + 1}. [${i.category}] ${i.detail}`).join('\n')}
- Tech Stack: ${techStack.join(', ')}
- Missing: ${missingCritical.length > 0 ? missingCritical.join(', ') : 'Nothing critical missing'}

Write the cold outreach email now. Remember: trigger first, audit as evidence, under 150 words.`
}
