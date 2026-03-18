# ReviewSniper Setup for Anne Metthe

## Quick Setup (5 minutes)

### Step 1: Create Account

1. Go to https://reviewsniper.app
2. Click "Get Started" or "Sign Up"
3. Use:
   - Email: `anne@annemetthe.com` (or annemetthe1@gmail.com temporarily)
   - Name: Anne Metthe
   - Business: Anne Metthe Real Estate
   - Type: Real Estate Agent

### Step 2: Connect Platforms

Connect these review sources:

**Google Business Profile:**
- Click "Connect Google"
- Sign in with Anne's Google account
- Select her business listing

**Zillow:**
- Click "Connect Zillow"
- Enter Zillow agent profile URL
- Authorize access

**Realtor.com:**
- Click "Connect Realtor.com"
- Enter profile URL
- Authorize access

### Step 3: Configure Notifications

Set up alerts:
- ✅ Email on new reviews
- ✅ SMS for reviews under 3 stars (optional)
- Email: anne@annemetthe.com
- Phone: (603) 929-3329

### Step 4: Generate Email Signature Link

1. Go to Settings → Integrations
2. Copy "Review Request Link"
3. Add to email signature (I'll create this for Google Workspace)

### Step 5: Connect to CRM

1. In ReviewSniper: Settings → Webhooks
2. Add webhook URL: `https://realty-crm-anne-metthe.vercel.app/api/webhooks/reviews`
3. Select events: "New Review Posted"
4. This will automatically log reviews in the CRM

---

## Email Signature (For Google Workspace)

```html
Anne Metthe, REALTOR®
eXp Realty
📱 (603) 929-3329
📧 anne@annemetthe.com
🌐 annemetthe.com

⭐ Love my service? [Leave a review!](REVIEW_LINK_HERE)
```

---

## Admin Access (Patrick Only)

If you need to set this up on the ReviewSniper backend:

```bash
# Create account via admin panel or API
# Or manually invite from dashboard
```

---

## Pricing

- Free tier: Up to 50 reviews/month monitored
- Pro: $29/month for unlimited + advanced features
- Anne can start on free tier

---

## Support

Issues? Check ReviewSniper dashboard or contact support.
