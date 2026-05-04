# Cloudflare Web Analytics Setup

## Quick Setup (5 minutes)

1. **Go to:** https://dash.cloudflare.com/analytics/web-analytics
2. **Click "Add a site"** for each domain below
3. **Copy the token** from the JavaScript snippet
4. **Paste below**

## Domains & Tokens

```bash
# boxfordpartners.com
TOKEN_BOXFORD="58df6c36954f475eaef1bffa9d6566a1"  ✅ Already added

# reviewsniper.app
TOKEN_REVIEWSNIPER=""

# gravitasindex.com
TOKEN_GRAVITAS=""

# truevoicehq.com
TOKEN_TRUEVOICE=""

# loanhubos.com
TOKEN_LOANHUB=""

# titlewise.app
TOKEN_TITLEWISE=""

# getstreetinsights.com
TOKEN_STREETINSIGHTS=""

# theroundtaible.com
TOKEN_ROUNDTAIBLE=""
```

## Deploy Once You Have Tokens

### For Vite/SPA sites (have index.html):
```bash
# truevoicehq.com
cd ~/true-voice-insights
# Add before </body>:
<script defer src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "YOUR_TOKEN_HERE"}'></script>

# loanhubos.com
cd ~/unified-mortgage-hub
# Add before </body>

# getstreetinsights.com  
cd ~/market-signals
# Add before </body>

# theroundtaible.com
cd ~/roundtaible-debates
# Add before </body>
```

### For Next.js sites (no index.html):
Add to `app/layout.tsx` or `pages/_document.tsx`:

```typescript
// reviewsniper.app
// gravitasindex.com
// titlewise.app

<Script
  defer
  src="https://static.cloudflareinsights.com/beacon.min.js"
  data-cf-beacon='{"token": "YOUR_TOKEN_HERE"}'
/>
```

## Batch Deploy Script

Once all tokens are collected, run:
```bash
bash /Users/patrickmitchell/boxford-crm/scripts/add-cloudflare-analytics.sh
```

(Update tokens in script first)
