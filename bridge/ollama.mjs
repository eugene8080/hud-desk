// The bridge only sends text and image prompts to loopback Ollama.
const ORIGIN = 'http://127.0.0.1:11434';

export function ollamaRequest(path, data, transport = fetch, signal = AbortSignal.timeout(180_000)) {
  return transport(ORIGIN + path, {
    ...(data !== undefined && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }),
    redirect: 'error', signal,
  });
}

export async function ollamaJson(path, data, transport, timeout) {
  const response = await ollamaRequest(path, data, transport, AbortSignal.timeout(timeout));
  if (!response.ok) throw Object.assign(new Error('Local model request failed'), { ollamaStatus: response.status });
  return response.json();
}
