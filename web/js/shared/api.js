/** Sends a request, and returns the JSON response or throws an error with the server's message. */
export async function request(url, { body, ...options } = {}) {
  if (body !== undefined) {
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(body);
  }

  const response = await fetch(url, options);
  const isJson = response.headers.get("content-type")?.includes("application/json");
  const data = isJson ? await response.json() : null;

  if (!response.ok || !isJson) {
    throw new Error(data?.error || `Server tidak merespons dengan benar (${response.status}).`);
  }
  return data;
}

export const post = (url, body, options) => request(url, { ...options, method: "POST", body });
