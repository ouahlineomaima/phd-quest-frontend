const target = new URL(process.env.PHDQ_AUTH_PROXY_TARGET || 'http://127.0.0.1:3000');
if (
  target.protocol !== 'http:' ||
  !['localhost', '127.0.0.1'].includes(target.hostname) ||
  target.username ||
  target.password ||
  target.pathname !== '/' ||
  target.search ||
  target.hash ||
  Number(target.port) < 1024 ||
  [3100, 4200, 4300, 27017].includes(Number(target.port))
)
  throw new Error('Use the canonical local authenticated API only.');
module.exports = {
  '/api/**': {
    target: target.origin,
    secure: false,
    changeOrigin: false,
  },
};
