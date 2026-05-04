#!/bin/bash
# Add Cloudflare Web Analytics to all product sites
# You'll need to create a Web Analytics site for each domain in Cloudflare first

echo "📊 Adding Cloudflare Web Analytics to all sites..."
echo ""
echo "⚠️  NOTE: You need to create Web Analytics sites in Cloudflare dashboard first:"
echo "   https://dash.cloudflare.com -> Analytics -> Web Analytics -> Add a site"
echo ""
echo "For each domain, get the token and add it below..."
echo ""

# Cloudflare Analytics snippet template
CLOUDFLARE_SNIPPET='<!-- Cloudflare Web Analytics --><script defer src='\''https://static.cloudflareinsights.com/beacon.min.js'\'' data-cf-beacon='\''{"token": "TOKEN_HERE"}'\''></script><!-- End Cloudflare Web Analytics -->'

add_analytics() {
  local site_path=$1
  local domain=$2
  local token=$3
  local site_name=$(basename "$site_path")

  echo "📦 $site_name ($domain)"

  if [ -z "$token" ]; then
    echo "  ⏭️  No token provided, skipping"
    echo ""
    return
  fi

  if [ ! -d "$site_path" ]; then
    echo "  ⚠️  Directory not found, skipping"
    echo ""
    return
  fi

  cd "$site_path" || return

  # Create the analytics snippet with the token
  local snippet="<!-- Cloudflare Web Analytics --><script defer src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{\"token\": \"$token\"}'></script><!-- End Cloudflare Web Analytics -->"

  # Add to index.html if it exists
  if [ -f "index.html" ]; then
    if grep -q "cloudflareinsights" index.html; then
      echo "  ✓ Cloudflare analytics already installed"
    else
      # Add before closing </body> tag
      sed -i.bak "s|</body>|    $snippet\n  </body>|" index.html
      echo "  ✓ Analytics added to index.html"
    fi
  else
    echo "  ℹ️  No index.html found - add manually to layout/head component"
  fi

  echo ""
}

# Add analytics to each site
# Replace TOKEN_HERE with actual tokens from Cloudflare dashboard

add_analytics "/Users/patrickmitchell/boxfordsite" "boxfordpartners.com" "58df6c36954f475eaef1bffa9d6566a1"
add_analytics "/Users/patrickmitchell/reviewsniper" "reviewsniper.app" ""  # Add token here
add_analytics "/Users/patrickmitchell/gravitasindex" "gravitasindex.com" ""  # Add token here
add_analytics "/Users/patrickmitchell/true-voice-insights" "truevoicehq.com" ""  # Add token here
add_analytics "/Users/patrickmitchell/unified-mortgage-hub" "loanhubos.com" ""  # Add token here
add_analytics "/Users/patrickmitchell/titlewise" "titlewise.app" ""  # Add token here
add_analytics "/Users/patrickmitchell/market-signals" "getstreetinsights.com" ""  # Add token here
add_analytics "/Users/patrickmitchell/roundtaible-debates" "theroundtaible.com" ""  # Add token here

echo "✅ Cloudflare analytics setup complete!"
echo ""
echo "For Next.js/React sites without index.html:"
echo "  - Add the snippet to app/layout.tsx or pages/_document.tsx"
echo "  - Or create a CloudflareAnalytics component"
