# Postmark SMS Setup for boxford-crm

## Status
SMS capability has been added to the proposals module. Postmark SMS must be enabled on your account before it will work.

## What's Been Built
1. **API Endpoint:** `/app/api/proposals/sms/route.ts` — sends proposals via SMS
2. **UI Button:** MessageSquare icon in proposals list — opens SMS modal
3. **SMS Modal:** Phone number input + custom message field

## Required Environment Variables
Add these to Vercel:

```bash
POSTMARK_API_KEY=your_existing_key
POSTMARK_SMS_FROM_PHONE=+16035551234  # Your SMS-enabled phone number
```

## Postmark SMS Activation Steps

### 1. Check if SMS is Available
- Log into [Postmark](https://account.postmarkapp.com)
- Navigate to your server (mailBOXFORD Server ID: 18970303)
- Look for "SMS" in the sidebar or settings
- If not visible, SMS may not be available in your region or plan

### 2. Enable SMS (if available)
- Contact Postmark support via in-app chat or support@postmarkapp.com
- Request SMS capability for your account
- Provide:
  - Use case: "Sending proposal links to potential clients"
  - Expected monthly volume: ~50-100 messages
  - Compliance: US-based, opt-in recipients only

### 3. Get an SMS Phone Number
Postmark may provide a number or integrate with Twilio. Follow their instructions.

### 4. Test the Integration
Once enabled:
1. Add `POSTMARK_SMS_FROM_PHONE` to Vercel env vars
2. Redeploy: `vercel --prod`
3. Test from a proposal in the CRM

## Fallback: If Postmark SMS Unavailable
If Postmark doesn't support SMS in your region or plan, consider:
- **Twilio** (separate service, ~$0.0079/SMS in US)
- **AWS SNS** (already have AWS account, ~$0.00645/SMS)

The SMS endpoint can be easily adapted for either provider.

## API Notes
- The current implementation assumes Postmark's SMS endpoint is `/messages/outbound-sms`
- Verify the actual endpoint from Postmark SMS docs once enabled
- Error handling includes detection for "SMS not enabled" (404/405 responses)

## Message Format
Default SMS (if no custom message):
```
Hi [Contact Name], I've prepared a proposal for [Company]. View it here: [tracking URL]

- Patrick Mitchell, Boxford Partners
```

The tracking URL updates proposal status to "viewed" on first click.
