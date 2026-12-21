export async function movieCacheVersion(redis) {
  return (await redis?.get('cache:movies:version').catch(() => null)) ?? '0';
}

export async function invalidateMovieCache(redis) {
  await redis?.incr('cache:movies:version').catch(() => {});
}
