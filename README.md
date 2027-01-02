# সুপারী ভ্যালি রেস্টুরেন্ট সফটওয়্যার

## ১. Supabase
1. supabase.com-এ নতুন project খুলুন।
2. SQL Editor-এ `supabase.sql` পুরোটা পেস্ট করে Run করুন।
3. Authentication > Users > Add user: ম্যানেজারের ইমেইল ও পাসওয়ার্ড দিন (Auto confirm চালু)।
4. SQL Editor-এ চালান (ইমেইল বদলে):
   `insert into staff select id from auth.users where email='manager@example.com';`
5. Authentication সেটিংস থেকে নতুন sign up বন্ধ রাখুন।
6. Project Settings > API থেকে Project URL ও publishable/anon key নিয়ে `config.js`-এ বসান।

## ২. GitHub
নতুন repository খুলে এই ফোল্ডারের সব ফাইল আপলোড করুন (Add file > Upload files)।

## ৩. Vercel
Add New > Project > repository বেছে নিন > Framework: Other > Deploy। Build command লাগবে না।
**জরুরি:** Vercel-এর ফ্রি Hobby প্ল্যান ব্যবসার কাজে ব্যবহার করা যায় না। রেস্টুরেন্টের জন্য Pro প্ল্যান নিতে হবে।

## ৪. ব্যবহার
- কাস্টমার: সাইটের মূল লিঙ্ক। নাম দিয়ে অর্ডার করবে।
- ম্যানেজার: লিঙ্কের শেষে `/#staff` দিয়ে লগইন।
- ম্যানেজারের পেজ খোলা ও স্ক্রিন চালু রাখুন, আর শব্দের জন্য একবার স্ক্রিনে চাপ দিন।

## ৫. ব্যাকআপ
হিসাব ট্যাব থেকে নিয়মিত Excel ফাইল ডাউনলোড করুন।

## আপডেট
আগে পুরোনো `supabase.sql` চালিয়ে থাকলে `update.sql` চালান, নতুন project হলে শুধু `supabase.sql`।

## পুশ নোটিফিকেশন (পেজ বন্ধ থাকলেও)
1. সাইট ডিপ্লয়ের পর `/keys.html` খুলে key বানান।
2. `config.js`-এ `vapid:'Public key'` বসান।
3. Supabase > Edge Functions > নতুন function `push`: `push-function.ts`-এর কোড পেস্ট করে Deploy করুন। "Verify JWT" বন্ধ রাখুন।
4. Edge Function Secrets: `VAPID_PUBLIC`, `VAPID_PRIVATE`, `VAPID_SUBJECT` (mailto:আপনার ইমেইল), `WEBHOOK_SECRET` (নিজের বানানো লম্বা গোপন শব্দ)।
5. Database > Webhooks: table `orders`, event Insert, POST করুন function-এর URL-এ, header `x-secret` = WEBHOOK_SECRET।
6. ফোনের Chrome-এ সাইট খুলে `/#staff`-এ লগইন, মেনু থেকে "Add to Home screen/Install app"। তারপর অর্ডার ট্যাবে নোটিফিকেশন চালু করুন।

## আপনার মেনু
`supabase.sql` (বা `update.sql`) চালানোর পর `menu.sql` একবার চালান। `menu-*.jpg` ছবিগুলোও GitHub-এ আপলোড করুন। `config.js` না থাকলে `config.example.js`-এর নাম বদলে `config.js` করুন।
