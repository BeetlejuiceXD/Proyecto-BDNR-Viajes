const root = '/api';

async function get(path) {
  const response = await fetch(root + path, { headers: { Accept: 'application/json' } });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.detail || `Error HTTP ${response.status}`);
  }
  return response.json();
}

export const realApi = {
  health: () => get('/health'),
  overview: () => get('/overview'),
  destinations: () => get('/destinations'),
  destination: id => get(`/destinations/${encodeURIComponent(id)}`),
  users: () => get('/users'),
  profile: id => get(`/users/${encodeURIComponent(id)}`),
  lab: (query, filters) => get(`/lab?${new URLSearchParams({ query, ...filters })}`),
};
