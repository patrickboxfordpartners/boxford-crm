# Moving Clerk to Production Mode

## Current Status
- **Local:** Using test keys (`pk_test_...`, `sk_test_...`)
- **Vercel:** Has production keys configured (set 44 days ago)
- **Issue:** Need to verify production keys are active and working

## Steps to Complete Production Setup

### 1. Log into Clerk Dashboard
https://dashboard.clerk.com

### 2. Select the Correct Application
- Look for "boxford-crm" or the application used for this project
- If multiple apps exist, verify by checking the domain settings

### 3. Switch to Production Instance
- In the top navigation, you'll see "Development" or "Production" toggle
- Switch to **Production**

### 4. Get Production Keys
Navigate to: **API Keys** section

You'll see:
- **Publishable Key** (starts with `pk_live_...`)
- **Secret Key** (starts with `sk_live_...`)

### 5. Update Vercel Environment Variables
```bash
cd /Users/patrickmitchell/boxford-crm

# Add production keys
vercel env add NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY production
# Paste: pk_live_...

vercel env add CLERK_SECRET_KEY production
# Paste: sk_live_...

# Remove the old CLERK_PUBLISHABLE_KEY if it exists (duplicate)
vercel env rm CLERK_PUBLISHABLE_KEY production
```

### 6. Configure Production Domain in Clerk
In Clerk dashboard under **Domains**:
- Add your production domain: `boxford-crm.vercel.app` (or custom domain)
- Clerk will verify the domain

### 7. Update Sign-in/Sign-up URLs (if needed)
In Clerk dashboard under **Paths**:
- Sign-in URL: `/sign-in`
- Sign-up URL: `/sign-up`
- After sign-in: `/`
- After sign-up: `/`

### 8. Enable Production Features
In Clerk dashboard, verify these are configured:
- **Email verification:** Required (recommended)
- **Social providers:** Configure Google, GitHub, etc. if needed
- **User management:** Set allowed email domains if restricting access

### 9. Deploy to Production
```bash
vercel --prod
```

### 10. Test Production
1. Visit https://boxford-crm.vercel.app
2. Try signing up with a new account
3. Verify email verification works
4. Test all auth-protected routes

## Current Vercel Env Vars (Production)
- ✅ `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
- ✅ `CLERK_SECRET_KEY`
- ⚠️ `CLERK_PUBLISHABLE_KEY` — duplicate, can be removed

## Common Issues

### "Development instance only" warning
- You're still using test keys instead of production keys

### Email verification not working
- Check email provider settings in Clerk (Clerk uses their own email by default)
- Custom domain email requires DNS verification

### Users can't sign in after switch
- Clerk Development and Production are separate databases
- Users need to sign up again in production
- Consider exporting users from Development if needed

## Checklist
- [ ] Log into Clerk dashboard
- [ ] Switch to Production instance
- [ ] Copy production publishable key (`pk_live_...`)
- [ ] Copy production secret key (`sk_live_...`)
- [ ] Update Vercel production env vars
- [ ] Remove duplicate `CLERK_PUBLISHABLE_KEY`
- [ ] Add production domain in Clerk
- [ ] Deploy to production
- [ ] Test sign-up flow
- [ ] Test sign-in flow
- [ ] Verify auth-protected routes work
