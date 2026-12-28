
self.addEventListener('install', (event) => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(clients.claim());
});

self.addEventListener('push', function (event) {
    if (event.data) {
        const data = event.data.json();
        const isCall = data.type === 'call' || data.type === 'group-call' || data.data?.type === 'call' || data.data?.type === 'group-call';
        const options = {
            body: data.body,
            icon: data.icon || '/vite.svg',
            badge: data.badge || '/vite.svg',
            vibrate: isCall ? [500, 200, 500, 200, 500] : [200, 100, 200],
            tag: data.tag, // Group notifications by conversation or call
            renotify: true, // Vibrate even if another notification with same tag is open
            requireInteraction: Boolean(data.requireInteraction || isCall),
            data: {
                url: data.data?.url || '/',
                chatId: data.data?.chatId,
                type: data.type || data.data?.type || 'message',
                callType: data.data?.callType,
                callerId: data.data?.callerId,
                roomId: data.data?.roomId
            }
        };
        event.waitUntil(
            self.registration.showNotification(data.title, options)
        );
    }
});

self.addEventListener('notificationclick', function (event) {
    console.log('Notification click received.');
    event.notification.close();

    const data = event.notification.data || {};
    const rawUrl = data.url || '/';
    const targetUrl = new URL(rawUrl, self.location.origin).href;
    const targetOrigin = new URL(targetUrl).origin;
    const isCall = data.type === 'call' || data.type === 'group-call';

    // Open the app or focus the matching window
    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
            // Check if a window for the target origin is already open
            for (let i = 0; i < clientList.length; i++) {
                let client = clientList[i];
                if (client.url && 'focus' in client) {
                    let clientOrigin;
                    try {
                        clientOrigin = new URL(client.url).origin;
                    } catch (e) {
                        continue;
                    }
                    if (clientOrigin === targetOrigin) {
                        // Avoid reloading the page during an incoming call so WebRTC/Socket state stays intact
                        if (!isCall && rawUrl && client.navigate && client.url !== targetUrl) {
                            client.navigate(targetUrl);
                        }
                        return client.focus();
                    }
                }
            }
            // If app is closed (or only a different origin like localhost is open), open the target URL
            if (clients.openWindow) {
                return clients.openWindow(targetUrl);
            }
        })
    );
});
