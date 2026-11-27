/** PM2 production config — run: npm run build && npm run start:pm2
 *  Instance count defaults to 2 (not "max"): each worker can spawn its own
 *  Puppeteer/Chrome process on demand, so one-per-core over-commits memory
 *  fast. Override with PM2_INSTANCES if the Railway plan has room to spare. */
module.exports = {
  apps: [
    {
      name: "optima-connect-api",
      script: "dist/server.js",
      instances: process.env.PM2_INSTANCES ? Number(process.env.PM2_INSTANCES) : 2,
      exec_mode: "cluster",
      autorestart: true,
      watch: false,
      max_memory_restart: "600M",
      listen_timeout: 10_000,
      kill_timeout: 8_000,
      env: {
        NODE_ENV: "development",
      },
      env_production: {
        NODE_ENV: "production",
      },
    },
  ],
};
