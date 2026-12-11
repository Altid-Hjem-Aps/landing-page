// One film with sound at a time on a page (HeroFilm, FilmPhone): a film that turns its sound on tells
// the others, and one whose sound is on goes quiet.
const EVENT = 'site-film-sound'

export function announceSound(video: HTMLVideoElement) {
  window.dispatchEvent(new CustomEvent<HTMLVideoElement>(EVENT, { detail: video }))
}

/** Calls then() when another film turns its sound on; returns the function that stops listening. */
export function onOtherSound(video: HTMLVideoElement, then: () => void): () => void {
  const listener = (event: Event) => {
    if ((event as CustomEvent<HTMLVideoElement>).detail !== video) then()
  }
  window.addEventListener(EVENT, listener)
  return () => window.removeEventListener(EVENT, listener)
}
