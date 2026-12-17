'use strict';
self.addEventListener('push',event=>{
 event.waitUntil(self.registration.showNotification('Decor Tap · New enquiry',{
  body:'A customer submitted a décor request. Open the planner inbox to review it.',
  tag:'decor-tap-enquiry',renotify:true
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil(self.clients.openWindow('/#inbox'));
});
