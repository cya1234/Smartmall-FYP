// lib/sse.js
// Server-Sent Events hub: keeps one long-lived response per open tab so a notification
// reaches the recipient immediately, without the browser polling.
//
// A tab that disconnects is removed on close; a dead socket is dropped the next time we
// try to write to it. This is deliberately in-memory — a restart drops the connections,
// and the client's EventSource reconnects on its own.
const clients = new Map(); // userId -> Set<res>

export function addClient(userId, res) {
    if (!clients.has(userId)) clients.set(userId, new Set());
    clients.get(userId).add(res);
    return () => removeClient(userId, res);
}

export function removeClient(userId, res) {
    const set = clients.get(userId);
    if (!set) return;
    set.delete(res);
    if (!set.size) clients.delete(userId);
}

export function pushToUser(userId, event, data) {
    const set = clients.get(userId);
    if (!set) return 0;
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    let sent = 0;
    for (const res of [...set]) {
        try {
            res.write(payload);
            sent += 1;
        } catch {
            removeClient(userId, res);
        }
    }
    return sent;
}

export function clientCount() {
    let n = 0;
    for (const set of clients.values()) n += set.size;
    return n;
}

/** A comment line once in a while keeps proxies from closing an idle connection. */
export function heartbeat(res) {
    try { res.write(': ping\n\n'); } catch { /* the close handler will clean up */ }
}
