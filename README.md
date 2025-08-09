# Telegram Auth Railway

## Deploy on Railway

1. Create an account on [Railway](https://railway.app)
2. Create a new project -> Deploy from GitHub
3. Push this code to a GitHub repo and link it to Railway
4. Go to Variables in Railway and set:
   - TG_API_ID=21061542
   - TG_API_HASH=056606b3c5b50fc9cfd5e84ab36c0373
   - MOCK=0 (set to 1 to use mock mode)
5. Deploy the service. Railway will give you a public HTTPS URL.
6. In your frontend, call `?api=https://<your-project>.up.railway.app`
