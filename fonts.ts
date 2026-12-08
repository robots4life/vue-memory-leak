export async function revealPageWhenFontsLoad() {
  // Explicitly request both faces even while the page is hidden.
  await Promise.allSettled([
    document.fonts.load("400 1rem Allo"),
    document.fonts.load("oblique 900 1rem Allo"),
  ])
  document.documentElement.classList.add("fonts-ready")
}
