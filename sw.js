self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window'}).then(l=>l[0]?l[0].focus():clients.openWindow('./#staff')))});
self.addEventListener('push',e=>{const d=e.data?e.data.json():{};e.waitUntil(self.registration.showNotification('সুপারী ভ্যালি',{body:d.body||'নতুন অর্ডার এসেছে',icon:'icon-192.png',tag:'order',renotify:true,vibrate:[200,100,200]}))});
self.addEventListener('fetch',()=>{});
