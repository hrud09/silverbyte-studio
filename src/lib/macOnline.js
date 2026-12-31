// Studio checks in at least every 30 minutes while it is running.
const ONLINE_MS = 40 * 60 * 1000;

export const macIsOnline = (device) => Boolean(device?.lastSeenAt) && new Date() - new Date(device.lastSeenAt) < ONLINE_MS;
