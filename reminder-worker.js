self.addEventListener('push',event=>{
 const msg=event.data.json()
 event.waitUntil(self.registration.showNotification('Daily FMS · '+msg.title,{
   body:msg.body,tag:msg.tag,data:{owner:msg.owner,id:msg.id},
   actions:msg.id?[{action:'snooze',title:'Snooze 10 min'},{action:'done',title:'Mark done'}]:[]
 }))
})
self.addEventListener('notificationclick',event=>{
 const {owner,id}=event.notification.data||{}
 event.notification.close()
 const url=new URL('./',self.registration.scope)
 if(id)url.hash='reminder='+encodeURIComponent(id)+'&account='+encodeURIComponent(owner)+'&action='+event.action
 event.waitUntil(self.clients.openWindow(url.href))
})
