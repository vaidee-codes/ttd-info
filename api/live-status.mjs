import { collectLiveStatus } from './_live-status.mjs';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ status: 'unavailable', reason: 'method_not_allowed' });
  }
  try {
    const status = await collectLiveStatus();
    // One upstream read every two minutes, however many people have the page open.
    // A partial answer is kept for less time so a recovered source shows up soon.
    const seconds = status.sources.every((source) => source.ok) ? 120 : 45;
    res.setHeader('Cache-Control', `public, s-maxage=${seconds}, stale-while-revalidate=300`);
    return res.status(200).json(status);
  } catch (error) {
    console.error('Live status failed', error);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).json({ status: 'unavailable', reason: 'sources_unavailable' });
  }
}
