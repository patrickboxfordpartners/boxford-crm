# Fix Clerk Production Mode - URGENT

## Problem Found
✅ **Publishable key is set:** `pk_live_...` (production key)  
❌ **Secret key is EMPTY:** `CLERK_SECRET_KEY=""`  

This is why boxford-crm is stuck in development mode — the backend can't authenticate without the secret key.

## Quick Fix (5 minutes)

### Step 1: Get Your Production Secret Key
1. Go to https://dashboard.clerk.com
2. Select your boxford-crm application
3. Switch to **Production** (top nav toggle)
4. Go to **API Keys** in sidebar
5. Copy the **Secret Key** (starts with `sk_live_...`)

### Step 2: Add Secret Key to Vercel
```bash
cd /Users/patrickmitchell/boxford-crm
vercel env add CLERK_SECRET_KEY production
```
Paste your `sk_live_...` key when prompted.

### Step 3: Remove Empty/Duplicate Keys
```bash
# Remove the empty CLERK_PUBLISHABLE_KEY (it's a duplicate)
vercel env rm CLERK_PUBLISHABLE_KEY production
```

### Step 4: Redeploy
```bash
vercel --prod
```

### Step 5: Test
Visit https://boxford-crm.vercel.app and verify:
- Sign-in works
- No "development mode" banner
- Auth-protected routes work

## What You Currently Have in Production

```
✅ NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = pk_live_Y2xlcmsuYm94Zm9yZHBhcnRuZXJzLmNvbSQ
❌ CLERK_SECRET_KEY = "" (EMPTY!)
⚠️ CLERK_PUBLISHABLE_KEY = "" (duplicate, should be removed)
```

## After Fix

```
✅ NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = pk_live_...
✅ CLERK_SECRET_KEY = sk_live_... (the one you'll add)
```

That's it! Once the secret key is added and you redeploy, boxford-crm will be in full production mode.
