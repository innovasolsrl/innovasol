// Client HTTP con limitazione delle richieste e retry, condiviso dai provider.
export function createRateLimitedFetcher({ perMinute, name }) {
  const interval = perMinute > 0 ? Math.ceil(60000 / perMinute) : 0;
  let last = 0;
  let chain = Promise.resolve();

  async function waitTurn() {
    const wait = Math.max(0, last + interval - Date.now());
    if (wait) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
  }

  return function fetchJson(url, headers = {}, { withHeaders = false } = {}) {
    const run = async () => {
      for (let attempt = 1; attempt <= 3; attempt++) {
        await waitTurn();
        let res;
        try {
          res = await fetch(url, { headers: { Accept: "application/json", ...headers } });
        } catch (err) {
          if (attempt === 3) throw new Error(`${name}: rete non raggiungibile (${err.message})`);
          continue;
        }
        if (res.status === 429 || res.status >= 500) {
          if (attempt === 3) throw new Error(`${name}: HTTP ${res.status}`);
          await new Promise((r) => setTimeout(r, 4000 * attempt));
          continue;
        }
        if (!res.ok) {
          const body = await res.text().catch(() => "");
          throw new Error(`${name}: HTTP ${res.status} ${body.slice(0, 200)}`);
        }
        const data = await res.json();
        return withHeaders ? { data, headers: res.headers } : data;
      }
    };
    const p = chain.then(run, run);
    chain = p.catch(() => {});
    return p;
  };
}
