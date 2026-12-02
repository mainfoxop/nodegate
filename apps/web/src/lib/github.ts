/** Repositório público do NodeGate (código aberto). */
export const GITHUB_URL = 'https://github.com/mainfoxop/nodegate';

/** Só mostra o número de estrelas a partir daqui (número baixo passa impressão de projeto parado). */
export const STARS_MIN_TO_SHOW = 10;

/**
 * Estrelas do repositório, lidas no servidor com cache de 1 h.
 * Falha ou demora (sem internet no build, limite da API) → null, e o botão aparece sem número.
 */
export async function githubStars(): Promise<number | null> {
  try {
    const r = await fetch('https://api.github.com/repos/mainfoxop/nodegate', {
      headers: { accept: 'application/vnd.github+json' },
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(2500),
    });
    if (!r.ok) return null;
    const n = (await r.json()).stargazers_count;
    return typeof n === 'number' ? n : null;
  } catch {
    return null;
  }
}

export const formatStars = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace('.', ',')} mil` : String(n));
