#!/bin/bash
# Add security headers and canonical URLs to all product sites

declare -A SITES
SITES=(
  ["/Users/patrickmitchell/boxfordsite"]="https://boxfordpartners.com"
  ["/Users/patrickmitchell/reviewsniper"]="https://reviewsniper.app"
  ["/Users/patrickmitchell/gravitasindex"]="https://gravitasindex.com"
  ["/Users/patrickmitchell/true-voice-insights"]="https://truevoicehq.com"
  ["/Users/patrickmitchell/unified-mortgage-hub"]="https://loanhubos.com"
  ["/Users/patrickmitchell/titlewise"]="https://titlewise.app"
  ["/Users/patrickmitchell/market-signals"]="https://getstreetinsights.com"
  ["/Users/patrickmitchell/roundtaible-debates"]="https://theroundtaible.com"
)

echo "🔧 Adding security headers to all sites..."
echo ""

for site_path in "${!SITES[@]}"; do
  domain="${SITES[$site_path]}"
  site_name=$(basename "$site_path")

  echo "📦 $site_name ($domain)"

  if [ ! -d "$site_path" ]; then
    echo "  ⚠️  Directory not found, skipping"
    continue
  fi

  cd "$site_path" || continue

  # Add or update vercel.json with security headers
  cat > vercel.json << 'EOF'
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
        }
      ]
    }
  ]
}
EOF

  echo "  ✓ Security headers added"

  # Add canonical URL to index.html if it exists
  if [ -f "index.html" ]; then
    if ! grep -q "canonical" index.html; then
      # Add canonical after charset
      sed -i.bak "s|<meta charset=\"UTF-8\" />|<meta charset=\"UTF-8\" />\n    <link rel=\"canonical\" href=\"$domain\" />|" index.html
      echo "  ✓ Canonical URL added to index.html"
    else
      echo "  ✓ Canonical URL already exists"
    fi
  fi

  echo ""
done

echo "✅ All sites updated!"
echo ""
echo "Next steps:"
echo "1. Review changes: cd to each site and run 'git diff'"
echo "2. Commit and push to deploy"
