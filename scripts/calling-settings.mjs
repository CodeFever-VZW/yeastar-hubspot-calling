// Decides how register-calling.mjs writes the settings, from the status of the GET that reads them.
// Only a 404 (no settings yet) leads to creating them; any other error stops the script.
export function chooseMethod(status) {
  if (status >= 200 && status < 300) return 'PATCH';
  if (status === 404) return 'POST';
  return null;
}
