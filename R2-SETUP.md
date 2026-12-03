# ☁️ Cloudflare R2 Setup Guide — College PYQ Portal

> PDF files को Cloudflare R2 पर store करने के लिए step-by-step guide।
> यह guide beginners के लिए Hindi + English में है।

---

## 📋 Overview (संक्षिप्त जानकारी)

| Feature | Details |
|---------|---------|
| **Storage** | Cloudflare R2 (S3-compatible) |
| **Free Tier** | 10 GB storage, 10 Million reads/month, 1 Million writes/month |
| **Worker** | `r2-upload-worker.js` — PDF upload, download, delete API |
| **Bucket Name** | `collegepyq-pdfs` |

---

## Step 1: Cloudflare Account बनाएं

1. [https://dash.cloudflare.com/sign-up](https://dash.cloudflare.com/sign-up) पर जाएं
2. Email और password डालकर **Sign Up** करें
3. Email verify करें (inbox में link आएगा)
4. Login करें

> **💡 Note:** Cloudflare account बिल्कुल **free** है। R2 का free tier भी बहुत generous है।

---

## Step 2: R2 Enable करें

1. Cloudflare Dashboard में login करें
2. Left sidebar में **R2 Object Storage** पर click करें
3. अगर पहली बार है तो **Get Started** / **Enable R2** button दिखेगा — उस पर click करें
4. Payment method add करना होगा (credit/debit card) — लेकिन **free tier में कोई charge नहीं लगेगा**
5. R2 activate हो जाएगा ✅

> **⚠️ Important:** Card add करना ज़रूरी है लेकिन free limits (10 GB storage, 10M reads) के अंदर कोई bill नहीं आएगा।

---

## Step 3: R2 Bucket बनाएं

1. R2 Dashboard में जाएं → **Create Bucket** पर click करें
2. Bucket name डालें: **`collegepyq-pdfs`**
3. Location: **Automatic** (या अपने nearest region को select करें)
4. **Create Bucket** पर click करें

Bucket बन गया! 🎉

---

## Step 4: API Token बनाएं

Worker को R2 access देने के लिए एक secure token बनाना होगा। यह token upload और delete requests को authorize करेगा।

### अपना custom API token बनाएं:

1. एक strong random token generate करें। Terminal में यह command चलाएं:

   ```bash
   # Node.js से random token generate करें
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

   या कोई भी long random string use कर सकते हैं (कम से कम 32 characters)।

2. इस token को safe जगह save करें — Step 6 में इसे worker environment variable में set करेंगे।

> **🔐 Security:** यह token आपके Admin Panel से worker को भेजा जाएगा। इसे किसी को share न करें।

---

## Step 5: Worker Deploy करें (Wrangler CLI)

### 5.1 — Node.js Install करें (अगर नहीं है)

[https://nodejs.org](https://nodejs.org) से LTS version download और install करें।

Verify करें:
```bash
node --version
npm --version
```

### 5.2 — Wrangler CLI Install करें

```bash
npm install -g wrangler
```

Verify करें:
```bash
wrangler --version
```

### 5.3 — Wrangler Login करें

```bash
wrangler login
```

Browser खुलेगा → Cloudflare authorize करें → Terminal में success message आएगा।

### 5.4 — `wrangler.toml` Configuration File बनाएं

अपने project folder (`d:\Arvind File\Demo PYQ college\`) में `wrangler.toml` file बनाएं:

```toml
# =============================================================
# Cloudflare Worker Configuration — College PYQ PDF Storage
# =============================================================

name = "collegepyq-r2-worker"
main = "r2-upload-worker.js"
compatibility_date = "2024-01-01"

# --- Account ID ---
# अपना Cloudflare Account ID यहां डालें
# Dashboard → Overview page → right sidebar में दिखेगा
account_id = "YOUR_ACCOUNT_ID_HERE"

# --- R2 Bucket Binding ---
[[r2_buckets]]
binding = "PDF_BUCKET"
bucket_name = "collegepyq-pdfs"

# --- Environment Variables ---
# API_TOKEN को wrangler secret से set करें (Step 6 देखें)
# यहां plaintext में न डालें!

# --- Custom Domain (Optional) ---
# routes = [
#   { pattern = "cdn.yourdomain.com/*", zone_name = "yourdomain.com" }
# ]
```

> **⚠️ `YOUR_ACCOUNT_ID_HERE` को अपने actual Account ID से replace करें!**
>
> Account ID कहां मिलेगा: Cloudflare Dashboard → किसी भी website पर click करें → Right sidebar → **Account ID** copy करें। या R2 Dashboard के URL में दिखेगा: `https://dash.cloudflare.com/<ACCOUNT_ID>/r2`

### 5.5 — Worker Deploy करें

Project folder में terminal खोलें और चलाएं:

```bash
wrangler deploy
```

Output कुछ ऐसा दिखेगा:
```
Uploaded collegepyq-r2-worker (1.23 sec)
Published collegepyq-r2-worker (0.45 sec)
  https://collegepyq-r2-worker.<your-subdomain>.workers.dev
```

**इस URL को copy करें** — यह आपका Worker URL है! 🚀

---

## Step 6: Environment Variables Set करें

API Token को **secret** के रूप में set करें (ताकि code में exposed न हो):

```bash
wrangler secret put API_TOKEN
```

Prompt आएगा — अपना token paste करें (Step 4 में generate किया था) और Enter दबाएं।

> **✅ Verify:** `wrangler secret list` से check कर सकते हैं कि secret set हो गया।

---

## Step 7: Custom Domain Setup (Optional / वैकल्पिक)

अगर आप `workers.dev` URL की जगह अपना custom domain use करना चाहते हैं:

### Option A: Workers Route (अगर domain Cloudflare पर है)

1. Cloudflare Dashboard → अपनी website → **Workers Routes**
2. **Add Route** करें:
   - Route: `cdn.yourdomain.com/*`
   - Worker: `collegepyq-r2-worker`
3. DNS में `cdn` subdomain add करें (AAAA record → `100::` → Proxied)

### Option B: Custom Domain (Simpler)

1. Worker Settings → **Triggers** → **Custom Domains**
2. `cdn.yourdomain.com` add करें
3. Cloudflare automatically DNS configure कर देगा

---

## Step 8: Admin Panel में Worker URL Set करें

अब अपने College PYQ Portal के Admin Panel में worker URL configure करें:

1. Admin Panel खोलें
2. Settings / Configuration section में जाएं
3. **R2 Worker URL** field में अपना worker URL डालें:
   ```
   https://collegepyq-r2-worker.<your-subdomain>.workers.dev
   ```
4. **API Token** field में वही token डालें जो Step 4 में generate किया था
5. Save करें

### Worker URL Test करें:

```bash
# Health check — should return 404 with route info
curl https://collegepyq-r2-worker.<your-subdomain>.workers.dev/

# Upload test
curl -X POST \
  -H "Authorization: Bearer YOUR_API_TOKEN" \
  -F "file=@test.pdf" \
  https://collegepyq-r2-worker.<your-subdomain>.workers.dev/upload

# Download test (use the URL returned from upload)
curl https://collegepyq-r2-worker.<your-subdomain>.workers.dev/file/pdfs/pdf_xxx.pdf
```

---

## 🔧 Troubleshooting (समस्या समाधान)

| Problem | Solution |
|---------|----------|
| `wrangler deploy` fails | Check कि `wrangler login` किया है और `account_id` सही है |
| Upload returns 401 | API_TOKEN check करें — `wrangler secret put API_TOKEN` फिर से चलाएं |
| CORS error in browser | Worker CORS headers check करें। Production में `ALLOWED_ORIGINS` को अपने domain पर set करें |
| File too large (413) | Max size 100 MB है। बड़ी file split करें |
| R2 bucket not found | Bucket name `collegepyq-pdfs` exactly match होना चाहिए `wrangler.toml` में |

---

## 📊 Free Tier Limits

| Resource | Free Limit | Expected Usage |
|----------|-----------|----------------|
| Storage | 10 GB / month | ~2000 PDFs (avg 5 MB each) |
| Class A ops (writes) | 1 Million / month | Enough for uploads |
| Class B ops (reads) | 10 Million / month | Enough for downloads |
| Egress | Free (no bandwidth charges!) | ✅ Unlimited |

> **💰 R2 का सबसे बड़ा advantage:** Egress (data transfer) पूरी तरह **FREE** है! AWS S3 में यह बहुत expensive होता है।

---

## 📁 Project Files

| File | Purpose |
|------|---------|
| `r2-upload-worker.js` | Cloudflare Worker code (upload/download/delete API) |
| `wrangler.toml` | Worker deployment configuration |
| `R2-SETUP.md` | यह setup guide |

---

## ✅ Quick Checklist

- [ ] Cloudflare account बनाया
- [ ] R2 enable किया
- [ ] `collegepyq-pdfs` bucket बनाया
- [ ] API token generate किया
- [ ] `wrangler.toml` में Account ID डाला
- [ ] `wrangler deploy` से worker deploy किया
- [ ] `wrangler secret put API_TOKEN` से token set किया
- [ ] Worker URL test किया
- [ ] Admin Panel में Worker URL और token set किया

**सब हो गया! 🎉 अब आपका PYQ Portal Cloudflare R2 से PDFs serve करेगा!**
