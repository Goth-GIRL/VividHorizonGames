import { getCollection } from 'astro:content';

const byDateDesc = (a: { data: { date: Date } }, b: { data: { date: Date } }) =>
  b.data.date.valueOf() - a.data.date.valueOf();

export async function getGames() {
  const games = await getCollection('games');
  return games.sort((a, b) => a.data.order - b.data.order || a.data.title.localeCompare(b.data.title));
}

export async function getNews(gameId?: string) {
  const items = await getCollection('news', ({ data }) => !data.draft && (!gameId || data.game?.id === gameId));
  return items.sort(byDateDesc);
}

export async function getPatches(gameId?: string) {
  const items = await getCollection('patches', ({ data }) => !data.draft && (!gameId || data.game.id === gameId));
  return items.sort(byDateDesc);
}

export async function getPages() {
  const items = await getCollection('pages', ({ data }) => !data.draft);
  return items.sort((a, b) => a.data.order - b.data.order || a.data.title.localeCompare(b.data.title));
}
