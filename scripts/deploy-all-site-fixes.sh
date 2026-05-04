#!/bin/bash
# Commit and push security headers to all sites

SITES=(
  "/Users/patrickmitchell/boxfordsite"
  "/Users/patrickmitchell/reviewsniper"
  "/Users/patrickmitchell/gravitasindex"
  "/Users/patrickmitchell/true-voice-insights"
  "/Users/patrickmitchell/unified-mortgage-hub"
  "/Users/patrickmitchell/titlewise"
  "/Users/patrickmitchell/market-signals"
  "/Users/patrickmitchell/roundtaible-debates"
)

COMMIT_MSG="Add security headers and canonical URLs

- X-Content-Type-Options: nosniff
- X-Frame-Options: DENY
- X-XSS-Protection: 1; mode=block
- Referrer-Policy: strict-origin-when-cross-origin
- Strict-Transport-Security: max-age=31536000
- Canonical URL tag for SEO

Improves security score and SEO fundamentals"

echo "🚀 Deploying security fixes to all sites..."
echo ""

for site in "${SITES[@]}"; do
  site_name=$(basename "$site")
  echo "📦 $site_name"

  if [ ! -d "$site" ]; then
    echo "  ⚠️  Not found, skipping"
    continue
  fi

  cd "$site" || continue

  # Check if there are changes
  if [[ -n $(git status -s) ]]; then
    git add vercel.json index.html* 2>/dev/null
    git commit -m "$COMMIT_MSG" 2>/dev/null

    if [ $? -eq 0 ]; then
      echo "  ✓ Committed"
      git push

      if [ $? -eq 0 ]; then
        echo "  ✓ Pushed (Vercel deploying...)"
      else
        echo "  ✗ Push failed"
      fi
    else
      echo "  ℹ️  No changes to commit"
    fi
  else
    echo "  ℹ️  No changes"
  fi

  echo ""
done

echo "✅ All sites deployed!"
echo ""
echo "Vercel will autodeploy each site in 2-3 minutes"
echo "Check deployment status: vercel ls"
