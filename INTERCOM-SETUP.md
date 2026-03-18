# Intercom Setup for Anne Metthe

## Quick Setup (10 minutes)

### Step 1: Create Workspace

1. Go to https://app.intercom.com/a/get-started
2. Click "Start Free Trial"
3. Enter:
   - Work email: `anne@annemetthe.com`
   - Name: Anne Metthe
   - Company: Anne Metthe Real Estate
   - Role: Real Estate Agent
   - Team size: Just me

### Step 2: Install on Website

1. In Intercom → Settings → Installation
2. Copy the installation code
3. Send to Patrick to add to annemetthe.com

**Installation Code:** (Will look like this)
```html
<script>
  window.intercomSettings = {
    api_base: "https://api-iam.intercom.io",
    app_id: "YOUR_APP_ID"
  };
</script>
<script>(function(){var w=window;var ic=w.Intercom;if(typeof ic==="function"){ic('reattach_activator');ic('update',w.intercomSettings);}else{var d=document;var i=function(){i.c(arguments);};i.q=[];i.c=function(args){i.q.push(args);};w.Intercom=i;var l=function(){var s=d.createElement('script');s.type='text/javascript';s.async=true;s.src='https://widget.intercom.io/widget/YOUR_APP_ID';var x=d.getElementsByTagName('script')[0];x.parentNode.insertBefore(s,x);};if(document.readyState==='complete'){l();}else if(w.attachEvent){w.attachEvent('onload',l);}else{w.addEventListener('load',l,false);}}})();
</script>
```

### Step 3: Configure AI Agent (Fin)

1. Go to Fin → Settings
2. Set up knowledge base:
   - Upload Anne's service information
   - Add market area details (Portsmouth, Rye, NH/MA)
   - Add FAQ responses

3. Configure behavior:
   - Tone: Professional, warm, knowledgeable
   - Goal: Qualify leads and schedule consultations
   - Handoff: Capture email/phone before ending chat

4. Set office hours:
   - Monday-Friday: 9 AM - 6 PM ET
   - Saturday: 10 AM - 4 PM ET
   - Sunday: Closed
   - After hours: "I'll have Anne reach out first thing!"

### Step 4: Create Lead Capture Form

When AI can't answer, collect:
- Name (required)
- Email (required)
- Phone (required)
- How can Anne help? (optional)
- Best time to call (optional)

### Step 5: Connect to CRM

**Option A: Email Integration (Easy)**
- Forward Intercom leads to: anne@annemetthe.com
- Manually add to CRM

**Option B: Webhook (Automated)**
1. In Intercom: Settings → Webhooks
2. Add endpoint: `https://realty-crm-anne-metthe.vercel.app/api/leads`
3. Subscribe to: "conversation.user.created", "user.created"
4. This auto-creates contacts in CRM

### Step 6: Customize Appearance

Match annemetthe.com branding:
- **Primary color:** #2a5e45 (deep forest green)
- **Widget position:** Bottom right
- **Greeting:** "Hi! 👋 Looking for your dream home in the Seacoast?"

---

## Sample AI Prompts/Knowledge Base

Add these to Fin:

**About Anne:**
- REALTOR® with eXp Realty
- Specializes in NH Seacoast and North Shore MA
- Markets: Portsmouth, Rye, New Castle, Exeter, Newburyport
- Focus on luxury waterfront properties
- Contact: (603) 929-3329

**Common Questions:**
- "What's the market like?" → Share recent trends
- "How much is my home worth?" → Offer free valuation
- "Are you accepting buyers?" → Yes! Let's chat about what you're looking for
- "What areas do you cover?" → NH Seacoast (Portsmouth, Rye, etc.) + North Shore MA

**Lead Qualification:**
If visitor asks about buying/selling:
1. "Are you looking to buy or sell?"
2. "What area are you interested in?"
3. "What's your timeline?"
4. "Best number to reach you?"
5. "I'll have Anne call you within 24 hours!"

---

## Pricing

- **Starter:** Free (basic chat)
- **Fin AI:** $99/month (AI-powered conversations)
- **Pro:** $199/month (advanced features)

**Recommendation:** Start with Fin AI ($99/mo) - pays for itself with 1 lead

---

## Integration with Email Signature

Add to Anne's email signature:
```
💬 Chat with my AI assistant anytime: annemetthe.com
```

---

## Monitoring & Analytics

Check these metrics weekly:
- Conversations started
- Leads captured
- Response satisfaction
- Common questions (add to knowledge base)

---

## Admin Access

**Login:** https://app.intercom.com
**Email:** anne@annemetthe.com
**Password:** (Set during signup)

---

## Support

- Intercom help: https://www.intercom.com/help
- Installation help: Contact Patrick
- AI training help: Intercom's Fin documentation
