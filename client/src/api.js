export async function request(path, { signal, method = 'GET', body } = {}) {
  const response = await fetch(`/api${path}`, {
    method, signal,
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {})
  });
  let data;
  try { data = await response.json(); }
  catch { throw new Error('The server returned an unreadable response. Check the connection.'); }
  if (!response.ok) {
    const error = new Error(data.error?.message || 'The request failed.');
    error.code = data.error?.code;
    throw error;
  }
  return data;
}
