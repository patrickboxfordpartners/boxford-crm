#!/bin/bash
# Add security headers to all Boxford product sites

SITES=(
  "/Users/patrickmitchell/boxfordsite"
  "/Users/patrickmitchell/reviewsniper"
  "/Users/patrickmitchell/gravitas-index"
  "/Users/patrickmitchell/true-voice-insights"
  "/Users/patrickmitchell/unified-mortgage-hub"
  "/Users/patrickmitchell/titlewise"
  "/Users/patrickmitchell/market-signals"
  "/Users/patrickmitchell/roundtaible-debates"
)

HEADERS_CONFIG='
{
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        {
          "key": "X-Content-Type-Options",
          "value": "nosniff"
        },
        {
          "key": "X-Frame-Options",
          "value": "DENY"
        },
        {
          "key": "X-XSS-Protection",
          "value": "1; mode=block"
        },
        {
          "key": "Referrer-Policy",
          "value": "strict-origin-when-cross-origin"
        },
        {
          "key": "Strict-Transport-Security",
          "value": "max-age=31536000; includeSubDomains"
        },
        {
          "key": "Content-Security-Policy",
          "value": "default-src '\''self'\''; script-src '\''self'\'' '\''unsafe-inline'\'' '\''unsafe-eval'\'' https://static.cloudflareinsights.com; style-src '\''self'\'' '\''unsafe-inline'\''; img-src '\''self'\'' data: https:; font-src '\''self'\'' data:; connect-src '\''self'\'' https://cloudflareinsights.com; frame-ancestors '\''none'\'';"
        }
      ]
    }
  ]
}
'

for site in "${SITES[@]}"; do
  if [ -d "$site" ]; then
    echo "Processing $site..."

    # Check if vercel.json exists
    if [ -f "$site/vercel.json" ]; then
      echo "  ✓ vercel.json exists, updating..."

      # Backup original
      cp "$site/vercel.json" "$site/vercel.json.backup"

      # Use jq to merge headers if available, otherwise manual
      if command -v jq &> /dev/null; then
        echo "$HEADERS_CONFIG" | jq -s '.[0] * .[1]' "$site/vercel.json" - > "$site/vercel.json.tmp"
        mv "$site/vercel.json.tmp" "$site/vercel.json"
        echo "  ✓ Headers merged with jq"
      else
        echo "  ⚠️  Manual merge needed (jq not installed)"
      fi
    else
      echo "  ✓ Creating new vercel.json with headers..."
      echo "$HEADERS_CONFIG" > "$site/vercel.json"
    fi

    echo "  ✓ Done"
  else
    echo "Skipping $site (not found)"
  fi
done

echo ""
echo "✅ Security headers added to all sites"
echo "Next: cd to each site, commit, and push to deploy"
