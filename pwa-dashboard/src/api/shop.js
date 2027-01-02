import { apiGet, apiPost } from './client.js';

export const fetchShop = token => apiGet('/shop', {}, token);
/** `price` : celui qu'on voit ; s'il vient de changer, le serveur refuse. */
export const buyItem = (token, id, price) => apiPost(`/shop/${id}/buy`, { price }, token);
