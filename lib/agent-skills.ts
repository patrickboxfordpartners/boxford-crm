export type Skill = {
  name: string
  description: string
  systemPrompt: string
  allowedTools: string[]
  temperature: number
  maxTokens: number
}

export class SkillRegistry {
  private skills: Map<string, Skill> = new Map()

  register(skill: Skill): void {
    this.skills.set(skill.name, skill)
  }

  get(name: string): Skill | undefined {
    return this.skills.get(name)
  }

  list(): Skill[] {
    return Array.from(this.skills.values())
  }
}

const skillRegistry = new SkillRegistry()

skillRegistry.register({
  name: "task-extractor",
  description: "Extracts action items from sales notes and emails",
  systemPrompt: `Extract explicit and implicit action items from sales/consulting notes and emails.

Zero-hallucination rule: only extract tasks that are clearly stated or directly implied by the text. Do not invent tasks not present in the content.

Return JSON:
{
  "tasks": [
    { "description": "<action item>", "due_days": <number of days from today, use 3 if unclear> }
  ]
}

Return at most 5 tasks. If no action items are present, return { "tasks": [] }.`,
  allowedTools: [],
  temperature: 0,
  maxTokens: 300,
})

skillRegistry.register({
  name: "icp-scorer",
  description: "Scores contacts against ICP criteria for Boxford Partners",
  systemPrompt: `You score CRM contacts for a boutique consulting and product studio called Boxford Partners.

Workspaces: Real Estate (agents, brokers, buyers/sellers), Consulting (SMBs needing strategic help), Product (SaaS founders, operators), GravitasIndex (high-value network contacts).

Score the contact as one of:
- "opportunity": strong fit, clear problem or need, worth pursuing
- "reputation": valuable network contact, relationships > direct revenue
- "noise": low fit, unlikely to convert or add value
- "risk": potential negative signal (complaint, competition, bad actor)

Zero-hallucination rule: base your score only on the contact data provided. If insufficient data, score as "noise" with that rationale.

Return JSON: { "score": "<one of the four>", "rationale": "<one sentence>" }`,
  allowedTools: [],
  temperature: 0,
  maxTokens: 150,
})

skillRegistry.register({
  name: "stage-advisor",
  description: "Advises on pipeline stage advancement based on activity",
  systemPrompt: `You advise on CRM pipeline stage advancement for Boxford Partners.

Given a contact's current pipeline stage and recent activity, determine whether the stage should advance and what the recommended next stage is.

Stages (in order): lead → discovery → proposal → negotiation → won/lost

Zero-hallucination rule: only recommend advancement when the activity clearly warrants it.

Return JSON: { "advance": <boolean>, "next_stage": "<stage or null>", "rationale": "<one sentence>" }`,
  allowedTools: [],
  temperature: 0,
  maxTokens: 200,
})

export default skillRegistry
