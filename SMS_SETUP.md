# Postmark SMS Setup for Proposals Module

**Date**: 2026-05-04  
**Status**: ⚠️ Requires Postmark SMS Activation

---

## Overview

The proposals module includes **SMS notification capability** to send proposal links via text message. This is already wired to use Postmark's SMS API, but **Postmark SMS requires explicit account setup**.

---

## Current Implementation

### Endpoint
`POST /api/proposals/sms`

### Request Body
```json
{
  "proposalId": "uuid",
  "phoneNumber": "+16035551234",
  "customMessage": "Optional personalized intro"
}
```

### SMS Message
```
Hi [Name], I've prepared a proposal for [Company]. 
View it here: [tracking-url]

- Patrick Mitchell, Boxford Partners
```

---

## Required Setup

1. **Enable SMS on Postmark** — Contact Postmark support
2. **Get dedicated phone number** — Postmark will provision
3. **Add env vars**:
   ```
   POSTMARK_SMS_FROM_PHONE=+16035551234
   ```
4. **Test the endpoint**

---

## Alternative: Skip SMS

SMS is **optional**. Email delivery works independently. If Postmark SMS is unavailable, hide the SMS button in the UI.

---

**Status**: Code complete, pending Postmark SMS activation.
