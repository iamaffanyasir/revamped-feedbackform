// Short device links: /t/<code> opens the tablet and /b/<code> the TV for one site,
// so nobody has to pick a site on a TV remote. <code> is the site's pair code.
import type { DeviceRole, Site } from './types';

const LETTER: Record<DeviceRole, string> = { kiosk: 't', board: 'b' };

export const shortPath = (role: DeviceRole, site?: Pick<Site, 'pair_code'> | null) =>
  site?.pair_code ? `/${LETTER[role]}/${site.pair_code}` : `/${LETTER[role]}`;
export const shortUrl = (role: DeviceRole, site?: Pick<Site, 'pair_code'> | null) =>
  `${typeof location !== 'undefined' ? location.origin : ''}${shortPath(role, site)}`;
/** The link without https://, which is what people type. */
export const typedUrl = (url: string) => url.replace(/^https?:\/\//, '');

const key = (role: DeviceRole) => `pt.pair.${role}`;
export const getPendingCode = (role: DeviceRole) => sessionStorage.getItem(key(role));
export const setPendingCode = (role: DeviceRole, code: string) => sessionStorage.setItem(key(role), code);
export const clearPendingCode = (role: DeviceRole) => sessionStorage.removeItem(key(role));
