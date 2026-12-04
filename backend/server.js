'use strict';
const config = require('./src/config');
const { createApp } = require('./src/app');

createApp().then(server => {
  server.listen(config.port, config.host, () => {
    console.log(`AzTurizm Guide işləyir: http://localhost:${config.port}`);
    if (!process.env.JWT_SECRET) console.log('Qeyd: JWT_SECRET təyin olunmayıb (yalnız development üçün uyğundur).');
  });
  const stop = () => server.close(() => process.exit(0));
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
}).catch(e => { console.error(e); process.exit(1); });
