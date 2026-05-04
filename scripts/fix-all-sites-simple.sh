#!/bin/bash
# Add security headers and canonical URLs to all product sites

echo "🔧 Adding security headers to all sites..."
echo ""

# Function to update a site
update_site() {
  local site_path=$1
  local domain=$2
  local site_name=$(basename "$site_path")

  echo "📦 $site_name ($domain)"

  if [ ! -d "$site_path" ]; then
    echo "  ⚠️  Directory not found, skipping"
    echo ""
    return
  fi

  cd "$site_path" || return

  # Backup existing vercel.json if it exists
  if [ -f "vercel.json" ]; then
    cp vercel.json vercel.json.backup
    echo "  ✓ Backed up existing vercel.json"
  fi

  # Create vercel.json with security headers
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

  echo "  ✓ Security headers added to vercel.json"

  # Add canonical URL to index.html if it exists
  if [ -f "index.html" ]; then
    if ! grep -q "canonical" index.html; then
      sed -i.bak "s|<meta charset=\"UTF-8\" />|<meta charset=\"UTF-8\" />\n    <link rel=\"canonical\" href=\"$domain\" />|" index.html
      echo "  ✓ Canonical URL added to index.html"
    else
      echo "  ✓ Canonical URL already exists in index.html"
    fi
  else
    echo "  ℹ️  No index.html found (might be Next.js or other framework)"
  fi

  echo ""
}

# Update all sites
update_site "/Users/patrickmitchell/boxfordsite" "https://boxfordpartners.com"
update_site "/Users/patrickmitchell/reviewsniper" "https://reviewsniper.app"
update_site "/Users/patrickmitchell/gravitasindex" "https://gravitasindex.com"
update_site "/Users/patrickmitchell/true-voice-insights" "https://truevoicehq.com"
update_site "/Users/patrickmitchell/unified-mortgage-hub" "https://loanhubos.com"
update_site "/Users/patrickmitchell/titlewise" "https://titlewise.app"
update_site "/Users/patrickmitchell/market-signals" "https://getstreetinsights.com"
update_site "/Users/patrickmitchell/roundtaible-debates" "https://theroundtaible.com"

echo "✅ All sites updated!"
echo ""
echo "Next steps:"
echo "1. Review changes: cd to each site and run 'git diff'"
echo "2. Run: git add vercel.json index.html* && git commit -m 'Add security headers and canonical URLs'"
echo "3. Push to deploy: git push"
