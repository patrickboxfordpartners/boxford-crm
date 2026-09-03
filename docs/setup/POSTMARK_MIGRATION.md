# Postmark Migration — boxford-crm Proposals Module

**Date**: 2026-05-04  
**Status**: Code Complete — Requires Postmark Setup + Vercel Env Update

---

## What Changed

✅ **Removed AWS SES** from all proposal email endpoints  
✅ **Added Postmark client** (`lib/email.ts`)  
✅ **Enhanced email design** — Premium gradient header, feature list, improved layout  
✅ **Consolidated email logic** — Single source of truth for proposal emails  

---

## Files Modified

### Created
- `lib/email.ts` — Postmark client + enhanced email templates

### Updated
- `app/api/proposals/email/route.ts` — Client-facing proposal email (SES → Postmark)
- `app/api/proposals/generate/route.ts` — Internal audit email (SES → Postmark)
- `app/api/cron/sequence-runner/route.ts` — Follow-up sequences (SES → Postmark)
- `.env.local` — Removed AWS SES vars, added `POSTMARK_API_KEY`

---

## Required Setup

### 1. Get Postmark Server Token

From your Postmark account (boxfordpartners.com domain already configured):

1. Go to: https://account.postmarkapp.com/servers
2. Select the **boxfordpartners.com** server
3. Navigate to **API Tokens**
4. Copy the **Server API token**

### 2. Update Vercel Environment Variables

**Production** (`boxford-crm` project on Vercel):

```bash
# Add new variable
POSTMARK_API_KEY=your-postmark-server-token-here

# Remove old variables (no longer needed)
AWS_ACCESS_KEY_ID
AWS_SECRET_ACCESS_KEY
AWS_REGION
```

**Also update `.env.local`** for local development:
```bash
POSTMARK_API_KEY=your-postmark-server-token-here
```

### 3. Redeploy

After updating Vercel env vars:
```bash
# Trigger redeploy (or push any change)
git commit --allow-empty -m "Trigger redeploy for Postmark migration"
git push origin main
```

---

## Email Improvements

### Before (AWS SES — Plain)
- Basic blue header
- Simple text layout
- Generic "View Proposal" button
- Minimal visual hierarchy

### After (Postmark — Premium)
- **Gradient header** (blue-to-lighter-blue)
- **Feature list with checkmarks** highlighting:
  - Complete Digital Health Analysis
  - Strategic Roadmap
  - Flexible Investment Options
- **"What Happens Next?" callout box** with next-step clarity
- **Improved typography** — better spacing, weights, colors
- **Professional footer** with confidentiality notice
- **Better mobile rendering** (viewport meta, responsive tables)
- **Open/click tracking** enabled by default

---

## Email Types Updated

### 1. Client Proposal Email
**Route**: `POST /api/proposals/email`  
**Trigger**: Manual send from CRM or proposal page  
**Postmark Tag**: `proposal`  
**Template Function**: `buildProposalEmail()`  

**Features**:
- Personalized greeting with custom message support
- Feature highlights with checkmark icons
- CTA button: "View Your Proposal →"
- Tracking URL redirects through `/api/proposals/view/[id]`
- Open + click tracking enabled

### 2. Internal Audit Email
**Route**: `POST /api/proposals/generate` (fire-and-forget)  
**Trigger**: Auto-sent when proposal generated  
**Recipient**: `patrick@boxfordpartners.com`  
**Postmark Tag**: `internal-audit`  

**Features**:
- Comprehensive site analysis scores
- Tech stack + analytics detection
- Performance metrics table
- Critical/warning/info issue breakdown
- Link to generated proposal

**No template changes** — HTML still inline in `generate/route.ts` (563 lines!)

### 3. Follow-Up Sequences
**Route**: `GET /api/cron/sequence-runner`  
**Trigger**: Vercel Cron (daily 2pm)  
**Schedule**: Days 3, 7, 14 after initial send  
**Postmark Tags**: `sequence-step-1`, `sequence-step-2`, `sequence-step-3`  

**Content** (plain text style):
- Step 1: "Just wanted to follow up..."
- Step 2: "Circling back one more time..."
- Step 3: "This will be my last follow-up..."

---

## Testing Checklist

Before marking this complete:

- [ ] Add `POSTMARK_API_KEY` to `.env.local`
- [ ] Test locally: Generate proposal → Email to client
- [ ] Verify email rendering in inbox (Gmail, Outlook, Apple Mail)
- [ ] Check tracking: Open + click events in Postmark Activity
- [ ] Add `POSTMARK_API_KEY` to Vercel production environment
- [ ] Remove AWS SES vars from Vercel
- [ ] Deploy to production
- [ ] Test production: Send proposal email, verify delivery
- [ ] Verify Vercel Cron sequence runner still works (check Activity in Postmark)

---

## Rollback Plan

If Postmark fails:

1. **Revert 4 files**:
   ```bash
   git revert HEAD  # Reverts the Postmark migration commit
   ```

2. **Restore AWS SES env vars** in Vercel

3. **Redeploy**

---

## Future Enhancements (Optional)

1. **Postmark Templates**: Move email HTML to Postmark's template editor for easier editing
2. **Follow-up sequence design**: Upgrade from plain-text to designed HTML like main proposal email
3. **Email analytics dashboard**: Pull Postmark stats into ops dashboard
4. **A/B testing**: Test different subject lines/CTAs via Postmark

---

## Notes

- **Postmark domain**: boxfordpartners.com already verified (confirmed in memory)
- **From address**: `Patrick Mitchell <hello@boxfordpartners.com>`
- **Reply-to**: Same as From (default)
- **Message stream**: `outbound` (default transactional stream)
- **Tracking**: Open + click tracking enabled for all proposal emails
- **AWS SES preserved elsewhere**: Other products (realty-crm, etc.) may still use SES — this only affects boxford-crm proposals module

---

**Status**: Ready for testing. Add Postmark API key to proceed.
