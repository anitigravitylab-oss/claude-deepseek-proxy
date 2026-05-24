module.exports = {
  apps: [{
    name: 'claude-proxy',
    script: './proxy.js',
    env: {
      DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY || '',
    },
    restart_delay: 3000,
    max_restarts: 10,
  }]
}
