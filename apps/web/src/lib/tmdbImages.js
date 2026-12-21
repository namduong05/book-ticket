export function tmdbImageSrcSet(url, widths) {
  if (!/^https:\/\/image\.tmdb\.org\/t\/p\/(?:w\d+|original)\/[^/?#]+$/.test(url)) {
    return undefined;
  }
  return widths.map((width) => {
    const source = url.replace(/\/(?:w\d+|original)\//, `/w${width}/`);
    return `${source} ${width}w`;
  }).join(', ');
}
