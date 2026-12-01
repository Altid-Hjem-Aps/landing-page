/** Sends this tab to `url`, as a tap on a link does. Its own module so a test can see where a page
 * went: jsdom cannot navigate, and window.location cannot be spied on. */
export function navigateTo(url: string): void {
  window.location.assign(url)
}
