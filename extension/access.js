// Chrome grants host access across ports. The worker also checks the exact
// origin (including port) before returning any photo.
function hostPattern(origin) {
  const url = new URL(origin);
  if (url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) {
    throw new Error('Unsupported site');
  }
  return url.protocol + '//' + url.hostname + '/*';
}
