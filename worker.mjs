import { httpServerHandler } from 'cloudflare:node';
import server from './server.js';
const api = httpServerHandler(server);
export default {
  fetch(request, env, ctx) {
    if (new URL(request.url).pathname.startsWith('/api/')) return api.fetch(request, env, ctx);
    return env.ASSETS.fetch(request);
  }
};
