// Decides whether the panel is running inside HubSpot.
// HubSpot's SDK trusts the first page that messages it, so without this check any website could
// frame the public panel and make Linkus dial a number of its choosing.

const HUBSPOT_ORIGIN = /^https:\/\/app(-[a-z0-9]+)?\.hubspot\.com$/;

export function isHubSpotOrigin(origin) {
  return typeof origin === 'string' && HUBSPOT_ORIGIN.test(origin);
}

function originOf(url) {
  try {
    return new URL(url).origin;
  } catch {
    return '';
  }
}

// ancestorOrigins (Chrome, Safari) lists every page the panel is framed in; all must be HubSpot.
// Browsers without it (Firefox) fall back to the referrer, which is the page that loaded the frame.
export function isEmbeddedByHubSpot({ isTop, ancestorOrigins, referrer }) {
  if (isTop) return false;
  if (ancestorOrigins && ancestorOrigins.length !== undefined) {
    const list = Array.from(ancestorOrigins);
    return list.length > 0 && list.every(isHubSpotOrigin);
  }
  return isHubSpotOrigin(originOf(referrer));
}
