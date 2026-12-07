# HomeFeast – Vercel Deploy Guide (Frontend + Backend ek hi project me)

## 1. MongoDB Atlas
- Network Access -> Add IP -> **0.0.0.0/0** (Vercel ka IP fixed nahi hota)

## 2. GitHub par push karo
```
git init && git add . && git commit -m "HomeFeast" 
git remote add origin <your-repo-url> && git push -u origin main
```
(.env aur node_modules .gitignore me hain, push nahi honge)

## 3. Vercel par import
- vercel.com -> Add New -> Project -> repo select
- Framework Preset: **Other**, Root Directory: **./** (project ka root)
- Build settings vercel.json se automatic aa jayengi

## 4. Environment Variables (Settings -> Environment Variables)
| Name | Value |
|---|---|
| MONGODB_URI | Atlas connection string |
| SESSION_SECRET | koi bhi lambi random string |
| NODE_ENV | production |
| RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET | (sirf agar payment use karna ho) |

`VITE_API_URL` **set mat karo** – frontend aur backend same domain par chalte hain.

## 5. Deploy -> test
- `https://<your-app>.vercel.app/api/health` -> JSON aana chahiye
- Admin banane ke liye local me ek baar: `node backend/createAdmin.js` (same MONGODB_URI ke saath)

## Kya change hua
- `api/index.js` – Vercel serverless entry (Express app)
- `vercel.json` – build + rewrites (/api, /auth, /dashboard -> backend, baaki -> React)
- `server.js` – app export, cached MongoDB connection, secure cookies on Vercel
- `client` – production me API same-origin (`""`), local dev me `localhost:7000`
- `sw.js` – API calls ab cache nahi hoti
