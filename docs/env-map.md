# Env & Keys Map (90-Day)
| Day | Kya chahiye | Sensitive? |
| --- | --- | --- |
| 1 | .env.example (VITE_POKI_DEV, VITE_BUILD_TAG); .env optional | NO |
| 2-12 | Kuch nahi | - |
| 13 | CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID (GitHub repo secrets) | YES (CI only) |
| 46-49 | VITE_POKI_DEV=1 dev / 0 prod (Poki SDK koi key nahi leta) | NO |
| 50-90 | Kuch nahi naya | - |
MVP me koi app secret exist nahi karta.
