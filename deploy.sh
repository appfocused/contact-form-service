#!/usr/bin/env bash
# Checks the code, then puts it live. Changes the code only: the function's
# settings, address and permissions stay as they are in AWS.
set -euo pipefail
cd "$(dirname "$0")"
export AWS_REGION=eu-west-1 AWS_PAGER=""
function=contact-form-service-production-send

npm run check
npm test
npm run build
rm -f dist/function.zip
(cd dist && zip -q function.zip handler.js)

# Keeps a copy of what is live now, to go back to
aws lambda publish-version --function-name "$function" \
  --query '[`Saved the live code as version`, Version]' --output text
aws lambda update-function-code --function-name "$function" \
  --zip-file fileb://dist/function.zip --query CodeSha256 --output text
aws lambda wait function-updated --function-name "$function"
echo "Live"
