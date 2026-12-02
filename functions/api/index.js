import { proxyApi } from '../../hosting/cloudflare/api-proxy.mjs';
export const onRequest = (context) => proxyApi(context);
