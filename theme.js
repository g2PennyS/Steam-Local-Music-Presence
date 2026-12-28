function install(albums) {
  if (window.__ssc) window.__ssc()
  const root = '.craqEUaUcW4-'
  const title = '.s4KB0-MlU8s-'
  const row = '.HQO6dta0XW8-'
  const image = '.D6TCD6yn0aI- img'
  const key = s => s.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
  const byTitle = new Map(albums.map(a => [key(a.album), a]))
  const style = document.createElement('style')
  style.textContent = `
    [data-ssc-label]{font-size:0!important}
    [data-ssc-label]::after{content:attr(data-ssc-label);font-size:var(--ssc-size,14px)}
    [data-ssc-icon]::before{content:"";display:inline-block;width:1em;height:1em;margin-right:.35em;background:var(--ssc-icon) center/contain no-repeat;font-size:var(--ssc-size,14px)}
    [data-ssc-art]{content:var(--ssc-art)!important;object-fit:contain;aspect-ratio:1}
    body:not(.BasicUI) [data-ssc-page] .BBw8eftr50w- .yqOJBWCE-es- ._4kNVU4VPTAg- {
      overflow-y:scroll!important;overflow-x:hidden!important;scrollbar-gutter:stable!important
    }`
  document.head.append(style)
  let active = new Map(), timer
  function reconcile(next) {
    for (const [el, [attr]] of active) {
      if (!next.has(el) || next.get(el)[0] !== attr) {
        el.removeAttribute(attr)
        el.removeAttribute('data-ssc-icon')
        el.style.removeProperty('--ssc-size')
        el.style.removeProperty('--ssc-icon')
        el.style.removeProperty('--ssc-art')
      }
    }
    for (const [el, [attr, value, icon]] of next) {
      if (active.get(el)?.[2] !== icon) {
        if (icon) { el.setAttribute('data-ssc-icon',''); el.style.setProperty('--ssc-icon', 'url("' + icon + '")') }
        else { el.removeAttribute('data-ssc-icon'); el.style.removeProperty('--ssc-icon') }
      }
      if (attr === 'data-ssc-art') {
        if (active.get(el)?.[1] !== value) el.style.setProperty('--ssc-art', 'url("' + value + '")')
        if (!el.hasAttribute(attr)) el.setAttribute(attr, '')
      } else if (el.getAttribute(attr) !== value) {
        if (attr === 'data-ssc-label' && !el.hasAttribute(attr))
          el.style.setProperty('--ssc-size', getComputedStyle(el).fontSize)
        el.setAttribute(attr, value)
      }
    }
    active = next
  }
  function refresh() {
    timer = null
    const next = new Map()
    for (const page of document.querySelectorAll(root)) {
      const heading = page.querySelector(title)
      const album = heading && byTitle.get(key(heading.textContent))
      if (!album) continue
      const rows = [...page.querySelectorAll(row)]
      if (rows.length !== album.tracks.length ||
          rows.some((el, i) => key(el.textContent) !== key(album.tracks[i].label))) continue
      next.set(page, ['data-ssc-page', ''])
      if (album.name) next.set(heading, ['data-ssc-label', album.name])
      const img = page.querySelector(image)
      if (album.cover && img) next.set(img, ['data-ssc-art', album.cover])
      rows.forEach((el, i) => {
        const {title, artist, cover} = album.tracks[i]
        next.set(el, ['data-ssc-label', artist ? title + ' - ' + artist : title, cover])
      })
    }
    reconcile(next)
  }
  const observer = new MutationObserver(records => {
    if (timer != null) return
    for (const m of records) {
      const el = m.target.nodeType === 1 ? m.target : m.target.parentElement
      if (el?.closest(root) || [...m.addedNodes, ...m.removedNodes].some(n =>
        n.nodeType === 1 && (n.matches(root) || n.querySelector(root)))) {
        timer = setTimeout(refresh, 120)
        break
      }
    }
  })
  function start() {
    observer.observe(document.body, {childList:true, subtree:true, characterData:true})
    refresh()
  }
  window.__ssc = () => {
    document.removeEventListener('DOMContentLoaded', start)
    observer.disconnect()
    clearTimeout(timer)
    reconcile(new Map())
    style.remove()
  }
  if (document.body) start()
  else document.addEventListener('DOMContentLoaded', start, {once:true})
}


