// New stickers say /P/1204-ABCD2345. There's no page there, so 404.html opens and sends them on to the app
const m = /^\/p\/(\d{1,6})(?:-([a-z0-9]+))?\/?$/i.exec(location.pathname);
if (m) location.replace('/?id=' + m[1] + (m[2] ? '&tag=' + m[2] : ''));
