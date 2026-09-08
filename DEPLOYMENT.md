# Deployment

Production: https://token-signal-fspersonal.vercel.app

Deploy with the connected Vercel account, project `token-signal`, omitting explicit teamId. Explicit teamId previously caused permission errors; the default account scope worked. Keep the user's public-access setting unchanged.

Static files: index.html, app.js, model.js, styles.css, favicon.svg, vercel.json, .vercelignore, data/points.json, data/meta.json, data/aa-catalogue.json, data/aa-catalogue-v4.2.json and assets/*.
No build step or secrets. Do not deploy temporary mobile QA wrappers, review images, conversation exports, or source archives (.vercelignore covers Image*.jpeg, token-signal-conversation.md, token-signal.html).

Validation: `node --test tests/model.test.mjs`; `node --check app.js`; browser inspection on desktop and 320/390px frames. Verify deployed source/asset responses and runtime before claiming completion.
