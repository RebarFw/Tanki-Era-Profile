import { demo } from './demo.js'
import { icon } from './icons.js'
import { tankRenderer } from './tank.js'

const main = document.querySelector('#main')
const details = document.querySelector('#details')
const lookup = document.querySelector('.lookup')
const search = document.querySelector('#search')
const results = document.querySelector('#results')
const number = value => value.toLocaleString('en-US')
const safe = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const playerPath = player => player === demo ? '/demo/Perfect' : `/player/${encodeURIComponent(player.username)}`
const itemImage = (image, lazy = false) => image ? `<img alt="" src="/assets/${safe(image)}.webp" ${lazy ? 'loading="lazy"' : ''}>` : ''
const kd = player => (player.kills / Math.max(1, player.deaths)).toFixed(2)
const duration = minutes => `${Math.floor(minutes / 60)}h ${minutes % 60}m`
const ranks = [
  '', 'Recruit', 'Private', 'Gefreiter', 'Corporal', 'Master Corporal', 'Sergeant',
  'Staff Sergeant', 'Master Sergeant', 'First Sergeant', 'Sergeant Major',
  'Warrant Officer 1', 'Warrant Officer 2', 'Warrant Officer 3', 'Warrant Officer 4', 'Warrant Officer 5',
  'Third Lieutenant', 'Second Lieutenant', 'First Lieutenant', 'Captain', 'Major', 'Lieutenant Colonel',
  'Colonel', 'Brigadier', 'Major General', 'Lieutenant General', 'General', 'Marshal',
  'Field Marshal', 'Commander', 'Generalissimo',
]
const thresholds = [
  0, 0, 100, 500, 1500, 3700, 7100, 12300, 20000, 29000, 41000, 57000, 76000,
  98000, 125000, 156000, 192000, 233000, 280000, 332000, 390000, 455000, 527000,
  606000, 692000, 787000, 889000, 1000000, 1122000, 1255000, 1400000,
]
const rankName = level => ranks[level] ?? `Legend ${level - 30}`
const rankXP = level => thresholds[level] ?? 1400000 + (level - 30) * 200000
const rankFor = xp => xp >= thresholds[30] ? 30 + Math.floor((xp - thresholds[30]) / 200000) : Math.max(1, thresholds.findLastIndex(minimum => xp >= minimum))
const badge = (level, premium = false) => `<img class="rank" src="/assets/ranks/${premium ? 'premium/' : ''}${Math.min(31, Number(level))}.png" alt="">`
const categories = { weapon: 'Turrets', hull: 'Hulls', paint: 'Paints', protection: 'Protections' }
const supplyNames = {
  health: 'Repair kit', armor: 'Double armor', double_damage: 'Double damage', n2o: 'Speed boost', mine: 'Mine',
}
const hour = 60 * 60 * 1000
const exportGrace = 65000

document.querySelectorAll('[data-icon]').forEach(element => element.innerHTML = icon(element.dataset.icon))

async function loadJSON(path) {
  const response = await fetch(path)
  if (!response.ok) throw new Error(`Could not load ${path}`, { cause: response.status })
  return response.json()
}

function livePlayer(row, catalog) {
  const garage = Object.fromEntries(Object.values(categories).map(category => [category, []]))
  for (const [kind, key, level] of row.items) {
    const entry = catalog[key]
    const spec = entry?.levels?.[level]
    const active = row.equipped[kind]
    garage[categories[kind]].push({
      key, name: entry?.name ?? key.replaceAll('_', ' '),
      equipped: Array.isArray(active) ? active.includes(key) : active === key,
      image: spec ? `garage/items/${key}-${level}` : null,
      level,
      tier: entry?.levels?.length > 1 ? `M${level}` : '',
      protection: spec?.resistance != null ? `${spec.resistance}% vs ${entry.against}` : '',
    })
  }
  for (const items of Object.values(garage)) {
    items.sort((first, second) => second.equipped - first.equipped || first.name.localeCompare(second.name))
  }
  const supplies = Object.entries(supplyNames)
    .filter(([key]) => Number.isSafeInteger(row.supplies[key]))
    .map(([key, name]) => [key, name, row.supplies[key]])
  const { drone_booster, drone_lifeguard } = row.supplies
  if (Number.isSafeInteger(drone_booster) && Number.isSafeInteger(drone_lifeguard)) {
    supplies.push(['battery', 'Batteries', drone_booster + drone_lifeguard])
  }
  return { ...row, playerRank: rankFor(row.xp), minesPlaced: row.supplies.mine, supplies, garage }
}

const loadBoard = period => loadJSON(`/api/${period}`).catch(() => null)
let players = []
let activeIndex = -1

async function loadPlayers() {
  try {
    const rows = await loadJSON('/api/players')
    players = rows.map(row => ({ ...row, playerRank: rankFor(row.xp) }))
      .sort((first, second) => first.username.localeCompare(second.username))
  } catch {
    if (!players?.length) players = await loadBoard('alltime')
  }
  if (!results.hidden) showResults()
}

function closeResults() {
  results.hidden = true
  activeIndex = -1
  search.setAttribute('aria-expanded', 'false')
  search.removeAttribute('aria-activedescendant')
}

function showResults() {
  const query = search.value.toLowerCase().trim()
  const matches = [...(players ?? []), demo].filter(player => player.username.toLowerCase().includes(query))
  matches.sort((first, second) => first.username.toLowerCase().indexOf(query) - second.username.toLowerCase().indexOf(query) || first.username.length - second.username.length)
  lookup.querySelector('kbd').hidden = !!search.value
  lookup.querySelector('button').hidden = !search.value
  closeResults()
  results.innerHTML = matches.slice(0, 7).map((player, index) => `
    <a role="option" id="match-${index}" aria-selected="false" tabindex="-1" href="${playerPath(player)}">
      ${badge(player.playerRank)} <b>${safe(player.username)}</b>
      <small>${player === demo ? 'Demo profile' : rankName(player.playerRank)}</small>
    </a>`).join('') || `<p>${players ? 'No matching player.' : 'Live search is unavailable.'}</p>`
  search.setAttribute('aria-expanded', 'true')
  results.hidden = false
}

loadPlayers()
search.addEventListener('focus', showResults)
search.addEventListener('input', showResults)
search.addEventListener('click', showResults)
lookup.addEventListener('reset', () => {
  search.value = ''
  search.focus()
  showResults()
})
lookup.addEventListener('submit', event => {
  event.preventDefault()
  const options = results.querySelectorAll('a')
  options[Math.max(0, activeIndex)]?.click()
})
lookup.addEventListener('focusout', event => {
  if (!lookup.contains(event.relatedTarget)) closeResults()
})
search.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    closeResults()
    search.blur()
  }
  if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return
  event.preventDefault()
  if (results.hidden) showResults()
  const options = results.querySelectorAll('a')
  if (!options.length) return
  const step = event.key === 'ArrowDown' ? 1 : -1
  activeIndex = activeIndex < 0 && step === -1 ? options.length - 1 : (activeIndex + step + options.length) % options.length
  options.forEach((option, index) => option.setAttribute('aria-selected', index === activeIndex))
  search.setAttribute('aria-activedescendant', options[activeIndex].id)
  options[activeIndex].scrollIntoView({ block: 'nearest' })
})
document.addEventListener('keydown', event => {
  if (event.key !== '/' || event.target === search || details.open || event.ctrlKey || event.metaKey) return
  event.preventDefault()
  search.focus()
})

function showDialog(content) {
  details.innerHTML = `<button class="close" aria-label="Close dialog">${icon('close')}</button>${content}`
  details.querySelector('button').onclick = () => details.close()
  details.showModal()
}
details.addEventListener('click', event => {
  if (event.target === details) details.close()
})

let toastTimer
async function share(player) {
  const url = location.origin + playerPath(player)
  try {
    await navigator.clipboard.writeText(url)
    const toast = document.querySelector('#toast')
    toast.textContent = 'Profile link copied'
    toast.hidden = false
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => toast.hidden = true, 2500)
  } catch {
    showDialog(`<section><h2 id="details-title">Share profile</h2><input readonly aria-label="Profile URL" value="${safe(url)}"></section>`)
    details.querySelector('input').select()
  }
}

const tankView = `<div class="viewer">
  <div class="turntable" aria-label="Rotate tank" aria-valuemin="0" aria-valuemax="359">
    <canvas></canvas>
  </div>
  <span>Loading tank…</span>
</div>`
let profileSession

async function setupTank(viewer, player, catalog, signal, previewPaint) {
  const slider = viewer.querySelector('.turntable')
  const canvas = viewer.querySelector('canvas')
  const label = viewer.querySelector('span')
  const equipped = category => player.garage[category].find(item => item.equipped)
  const turret = equipped('Turrets')
  const hull = equipped('Hulls')
  const paint = previewPaint ?? equipped('Paints')
  const model = item => item && catalog[item.key]?.levels[item.level]?.model
  let renderer
  try {
    if (!model(hull) || !model(turret) || !paint) throw new Error('Missing equipment')
    canvas.width = Math.min(1024, Math.max(560, Math.round(viewer.clientWidth * devicePixelRatio)))
    canvas.height = Math.round(canvas.width * 3 / 5)
    renderer = await tankRenderer(canvas, model(hull), model(turret), paint.key)
    if (signal.aborted) return
    renderer.draw(0)
    label.innerHTML = `${icon('rotate')} Drag to rotate`
  } catch {
    if (signal.aborted) return
    viewer.classList.add('unavailable')
    const fallback = previewPaint?.image ?? (player === demo ? 'tank/0' : turret?.image)
    viewer.innerHTML = `${itemImage(fallback)}<span>Tank preview unavailable</span>`
    return
  }

  let angle = 0
  let drag = null
  let pending = 0
  let visible = false
  let elapsed = 0
  let previousTime
  const animation = catalog[paint.key]?.animation
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  let playing = !motion.matches
  let requested = false
  let ready = false

  function canDraw() {
    return visible && !document.hidden && !signal.aborted && details.open === Boolean(previewPaint)
  }
  function requestDraw() {
    if (!pending && canDraw()) pending = requestAnimationFrame(update)
  }
  function update(time) {
    pending = 0
    if (!canDraw()) return
    const animate = ready && playing
    if (animate && previousTime != null) elapsed += time - previousTime
    previousTime = animate ? time : null
    const index = ready ? Math.floor(elapsed * animation.fps / 1000) % animation.frames : 0
    renderer.draw(angle, index)
    if (animate) requestDraw()
  }

  slider.tabIndex = 0
  slider.setAttribute('role', 'slider')
  slider.setAttribute('aria-valuenow', '0')
  function rotate(value) {
    angle = (value % 360 + 360) % 360
    slider.setAttribute('aria-valuenow', Math.round(angle) % 360)
    requestDraw()
  }
  slider.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return
    slider.setPointerCapture(event.pointerId)
    drag = { id: event.pointerId, x: event.clientX, angle, degreesPerPixel: 360 / Math.max(420, slider.clientWidth * 1.15) }
  }
  slider.onpointermove = event => {
    if (event.pointerId === drag?.id) rotate(drag.angle + (event.clientX - drag.x) * drag.degreesPerPixel)
  }
  slider.onlostpointercapture = () => drag = null
  slider.onkeydown = event => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') rotate(angle + 10)
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') rotate(angle - 10)
    else if (event.key === 'Home') rotate(0)
    else if (event.key === 'End') rotate(359)
    else return
    event.preventDefault()
  }

  function syncPlayback() {
    previousTime = null
    if (animation && playing && canDraw() && !requested) {
      requested = true
      renderer.loadAnimation(animation).then(() => {
        ready = true
        requestDraw()
      }).catch(() => toggle.remove()) // Keep the first frame if the animation is unavailable.
    }
    requestDraw()
  }
  const toggle = document.createElement('button')
  if (animation) {
    function setPlaying(value) {
      playing = value
      toggle.innerHTML = icon(playing ? 'pause' : 'play')
      toggle.title = playing ? 'Pause paint animation' : 'Play paint animation'
      toggle.setAttribute('aria-label', toggle.title)
      syncPlayback()
    }
    toggle.type = 'button'
    toggle.className = 'paint-toggle'
    toggle.onclick = () => setPlaying(!playing)
    label.append(toggle)
    setPlaying(playing)
    motion.addEventListener('change', () => setPlaying(!motion.matches), { signal })
  }
  const observer = new IntersectionObserver(entries => {
    visible = entries.at(-1).isIntersecting
    syncPlayback()
  })
  observer.observe(viewer)
  document.addEventListener('visibilitychange', syncPlayback, { signal })
  if (!previewPaint) details.addEventListener('close', syncPlayback, { signal })
  signal.addEventListener('abort', () => {
    observer.disconnect()
    cancelAnimationFrame(pending)
  })
}

function loadout(player) {
  const labels = { Turrets: 'Turret', Hulls: 'Hull', Paints: 'Paint' }
  return Object.entries(labels).map(([category, label]) => {
    const item = player.garage[category].find(item => item.equipped)
    if (!item) return `<div class="loadout-item"><span><small>${label}</small><strong>None</strong></span></div>`
    return `<button type="button" class="loadout-item" aria-haspopup="dialog" data-category="${category}" data-key="${safe(item.key)}" title="${safe(item.name)} ${item.tier}">
      ${itemImage(item.image)}
      <span><small>${label}</small><strong>${safe(item.name)}${item.tier ? ` <em>${item.tier}</em>` : ''}</strong></span>
    </button>`
  }).join('')
}

function freshness(timestamp) {
  const updated = new Date(timestamp * 1000)
  const expected = Math.floor((Date.now() - exportGrace) / hour) * hour
  const stale = updated.getTime() < expected
  const time = updated.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  return `<time datetime="${updated.toISOString()}" title="${safe(updated.toLocaleString())}" class="${stale ? 'stale' : ''}">${stale ? `Delayed · ${updated.toLocaleDateString()} ${time}` : `Updated ${time} · Hourly`}</time>`
}

function hero(player) {
  const rank = player.playerRank
  const start = rankXP(rank)
  const next = rankXP(rank + 1)
  const premium = player.premium === true
  return `<section class="panel hero" aria-label="Player profile">
    <header class="panel-title">
      <span>Tanker</span>
      ${player === demo ? '' : freshness(player.updatedAt)}
      <button class="share" title="Copy profile link" aria-label="Share profile">${icon('share')}<span>Share</span></button>
    </header>
    <div class="player-summary">
      <div>
        <div class="identity">
          ${badge(rank, premium)}
          <div>
            <div class="name-line">
              <h1>${safe(player.username)}</h1>
              ${premium ? '<span class="tag premium">Premium</span>' : ''}
              ${player === demo ? '<span class="tag">Demo</span>' : ''}
            </div>
            <div class="rank-label"><strong>${rankName(rank)}</strong><span>Rank ${rank}</span></div>
          </div>
        </div>
        <div class="experience">
          <div><strong>Experience</strong><span><b>${number(player.xp)}</b> / ${number(next)} XP</span></div>
          <progress aria-label="Progress to ${rankName(rank + 1)}" value="${player.xp - start}" max="${next - start}"></progress>
          <small>${number(next - player.xp)} XP to <b>${rankName(rank + 1)}</b></small>
        </div>
      </div>
      <div class="loadout" role="group" aria-label="Current equipment">${loadout(player)}</div>
    </div>
    ${tankView}
    ${stats(player)}
  </section>`
}

function stats(player) {
  const stats = [
    ['kills', 'Kills', number(player.kills)], ['deaths', 'Deaths', number(player.deaths)], ['ratio', 'K/D ratio', kd(player)],
    ...(player === demo ? [
      ['crystals', 'Crystals earned', number(player.crystals)], ['gold', 'Gold boxes', number(player.gold)],
      ['time', 'Time played', `${Math.floor(player.minutes / 1440)}d ${Math.floor(player.minutes / 60) % 24}h`],
    ] : [
      ['garage', 'Garage items', number(player.items.length)], ['mines', 'Mines placed', number(player.minesPlaced)],
      ['supplies', 'Supplies used', number(supplyTotal(player))],
    ]),
  ]
  return `<section class="overview" aria-labelledby="heading-overview">
    <div class="row-header"><h2 id="heading-overview">Overview</h2></div>
    <div class="stats">${stats.map(([type, label, value]) => `
      <div class="metric" data-stat="${type}">${icon(type)}<div><strong>${value}</strong><span>${label}</span></div></div>`).join('')}
    </div>
  </section>`
}

const supplyTotal = player => player.supplies.reduce((sum, item) => sum + item[2], 0)

function supplyCard([key, name, count]) {
  return `<div class="supply ${safe(key)}" role="listitem">
    <strong>${safe(name)}</strong>
    ${itemImage(`items/${key}`)}
    <b>${number(count)}</b>
  </div>`
}

function itemDetails(item, preview) {
  const { name, image, xp, minutes, protection, equipped, tier } = item
  return `<div class="item-art${protection ? ' protection-art' : ''}${preview ? ' paint-preview' : ''}">${equipped ? `<span class="equipped">${icon('check')}Equipped</span>` : ''}
    ${tier ? `<span class="tier">${tier}</span>` : ''}${preview ? tankView : itemImage(image)}</div>
    <strong class="item-name" id="details-title">${safe(name)}</strong>
    ${protection ? `<span class="protection">${safe(protection)}</span>` : ''}
    ${xp == null ? '' : `
    <span class="item-data"><span>XP earned</span><b>${number(xp)}</b></span>
    <span class="item-data"><span>Time played</span><b>${duration(minutes)}</b></span>
    <span class="item-data"><span>XP per hour</span><b>${number(Math.round(xp * 60 / minutes))}</b></span>`}`
}

function itemCard(category, item, animated, index) {
  const { key, name, image, xp, minutes, protection, equipped, tier } = item
  return `<button class="item${equipped ? ' current' : ''}" data-category="${category}" data-key="${safe(key)}"
      tabindex="${index ? -1 : 0}" aria-haspopup="dialog">
    <strong class="item-title">${safe(name)}${tier ? ` <span>${tier}</span>` : ''}</strong>
    <span class="item-preview">${image ? itemImage(image, true) : icon('garage')}</span>
    <span class="item-status">
      ${equipped ? `<span>${icon('check')}Equipped</span>` : ''}
      ${protection ? safe(protection) : animated ? `<span>${icon('play')}Animated</span>` : ''}
    </span>
    ${xp == null ? '' : `<span class="item-usage">${icon('time')}${duration(minutes)}<b>XP</b>${number(xp)}</span>`}
  </button>`
}

function garageRow(category, cards) {
  const id = category.toLowerCase()
  const supplies = category === 'Supplies'
  const title = supplies ? 'Supplies used' : category === 'Protections' ? 'Protection modules' : category
  return `<section class="garage-row" aria-labelledby="heading-${id}">
    <div class="row-header">
      <h3 id="heading-${id}">${title}</h3>
      ${category === 'Paints' ? `<span class="owned">Paints owned <b>${number(cards.length)}</b></span>` : ''}
      ${cards.length ? `<div class="row-controls" hidden>
        <button aria-label="Previous ${id}" aria-controls="items-${id}">${icon('down')}</button>
        <button aria-label="Next ${id}" aria-controls="items-${id}">${icon('down')}</button>
      </div>` : ''}
    </div>
    ${cards.length ? `<div class="items ${id}" id="items-${id}" ${supplies ? 'role="list"' : 'role="group"'} aria-labelledby="heading-${id}">
      ${cards.join('')}
    </div>` : `<p class="empty">No ${id} in this garage.</p>`}
  </section>`
}

function garage(player, catalog) {
  const rows = Object.values(categories).map(category => {
    const cards = player.garage[category].map((item, index) => {
      const animated = category === 'Paints' && catalog[item.key]?.animation
      return itemCard(category, item, animated, index)
    })
    return garageRow(category, cards)
  })
  return `<section class="panel garage">
    <header class="panel-title"><h2>Garage</h2></header>
    ${rows.join('')}
    ${garageRow('Supplies', player.supplies.map(supplyCard))}
  </section>`
}

function setupRow(list, offset, signal) {
  const controls = list.parentElement.querySelector('.row-controls')
  const [previous, next] = controls.children
  const cards = list.children
  const supplies = list.classList.contains('supplies')
  const updateControls = () => {
    const limit = list.scrollWidth - list.clientWidth
    controls.hidden = limit <= 1
    if (supplies) list.tabIndex = controls.hidden ? -1 : 0
    previous.disabled = list.scrollLeft <= 1
    next.disabled = list.scrollLeft >= limit - 1
  }
  function page(direction) {
    const step = cards.length > 1 ? cards[1].offsetLeft - cards[0].offsetLeft : list.clientWidth
    list.scrollBy({ left: direction * step * Math.max(1, Math.floor(list.clientWidth / step)),
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }
  previous.onclick = () => page(-1)
  next.onclick = () => page(1)
  list.scrollLeft = offset
  list.onscroll = updateControls
  const observer = new ResizeObserver(updateControls)
  observer.observe(list)
  signal.addEventListener('abort', () => observer.disconnect(), { once: true })

  // Tab once into a row. Arrow keys move between items or scroll the supply list.
  list.onfocusin = event => {
    if (!event.target.matches('.item')) return
    list.querySelector('[tabindex="0"]').tabIndex = -1
    event.target.tabIndex = 0
  }
  list.onkeydown = event => {
    const card = event.target
    if (supplies) {
      if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return
      event.preventDefault()
      if (event.key === 'Home') list.scrollLeft = 0
      else if (event.key === 'End') list.scrollLeft = list.scrollWidth
      else page(event.key === 'ArrowRight' ? 1 : -1)
      return
    }
    const target = { ArrowRight: card.nextElementSibling, ArrowLeft: card.previousElementSibling,
      Home: list.firstElementChild, End: list.lastElementChild }[event.key]
    if (!target) return
    event.preventDefault()
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  // Touch and trackpad scrolling are native. Capture a mouse drag only after it moves.
  let drag
  list.onpointerdown = event => {
    if (event.pointerType !== 'mouse' || event.button !== 0 || controls.hidden || !event.target.closest('.item, .supply')) return
    drag = { x: event.clientX, left: list.scrollLeft }
  }
  list.onpointermove = event => {
    if (!drag || !(event.buttons & 1)) return
    const distance = drag.x - event.clientX
    if (!list.hasPointerCapture(event.pointerId)) {
      if (Math.abs(distance) < 5) return
      list.setPointerCapture(event.pointerId)
      list.classList.add('dragging')
    }
    list.scrollLeft = drag.left + distance
  }
  list.onpointerleave = event => {
    if (!list.hasPointerCapture(event.pointerId)) drag = null
  }
  list.onpointerup = list.onpointercancel = list.onlostpointercapture = () => {
    drag = null
    list.classList.remove('dragging')
  }
}

function setupGarage(player, catalog, offsets, signal) {
  for (const list of main.querySelectorAll('.items')) setupRow(list, offsets[list.id] ?? 0, signal)
  main.onclick = event => {
    const button = event.target.closest('[data-key]')
    if (!button) return
    const { category, key } = button.dataset
    const item = player.garage[category].find(row => row.key === key)
    const preview = category === 'Paints' && !!catalog[key]?.animation
    showDialog(`<section class="item-detail">${itemDetails(item, preview)}</section>`)
    if (preview) {
      const session = new AbortController()
      setupTank(details.querySelector('.viewer'), player, catalog, session.signal, item)
      details.addEventListener('close', () => {
        session.abort()
        details.replaceChildren()
      }, { once: true })
    }
  }
}

function standings(player, rows, weekly) {
  if (!rows) return '<p>Rankings are temporarily unavailable.</p>'
  const position = rows.findIndex(row => row.username === player.username)
  if (position === -1) return `<p>Not on ${weekly ? 'this week’s' : 'the all-time'} mine leaderboard.</p>`
  const start = Math.max(0, Math.min(position - 1, rows.length - 3))
  return rows.slice(start, start + 3).map(row => `
    <a class="standing" href="${playerPath(row)}" ${row.username === player.username ? 'aria-current="page"' : ''}>
      <span>#${row.rank}</span>${badge(row.playerRank)}<b>${safe(row.username)}</b>
      <strong>${number(row.minesPlaced)} <small>mines${weekly ? ' this week' : ''}</small></strong>
    </a>`).join('')
}

function setupStandings(player) {
  for (const period of ['alltime', 'weekly']) {
    const section = document.getElementById(period)
    loadBoard(period).then(rows => { section.innerHTML = standings(player, rows, period === 'weekly') })
  }
}

function profile(player, catalog) {
  document.title = `${player.username} · Tanki Era`
  document.querySelector('#profile-link').href = playerPath(player)
  const offsets = Object.fromEntries([...main.querySelectorAll('.items')].map(list => [list.id, list.scrollLeft]))
  main.innerHTML = `${hero(player)}${garage(player, catalog)}${player === demo ? '' : `
    <div class="standings">
      <section class="panel note"><h2>${icon('trophy')}All-time mine rankings</h2><div id="alltime"><p>Loading rankings…</p></div></section>
      <section class="panel note"><h2>${icon('mines')}This week’s mine rankings</h2><div id="weekly"><p>Loading rankings…</p></div></section>
    </div>`}`
  main.querySelector('.share').onclick = () => share(player)
  profileSession?.abort()
  profileSession = new AbortController()
  setupTank(main.querySelector('.viewer'), player, catalog, profileSession.signal)
  setupGarage(player, catalog, offsets, profileSession.signal)
  if (player !== demo) setupStandings(player)
}

function leaderboard() {
  document.title = 'Mine leaderboard · Tanki Era'
  main.innerHTML = `<section class="panel board">
    <div class="section-title"><h1>${icon('trophy')}Mine leaderboard</h1><div class="categories" role="group" aria-label="Period">
      <button data-period="alltime">All time</button><button data-period="weekly">This week</button>
    </div></div><div class="table-wrap" aria-live="polite"></div></section>`
  const table = main.querySelector('.table-wrap')
  const buttons = main.querySelectorAll('[data-period]')
  let selected
  async function show(period) {
    selected = period
    table.innerHTML = '<p>Loading rankings…</p>'
    buttons.forEach(button => button.setAttribute('aria-pressed', button.dataset.period === period))
    const rows = await loadBoard(period)
    if (period !== selected) return
    if (!rows || !rows.length) {
      table.innerHTML = `<p>${rows ? 'No mines placed yet.' : 'Leaderboard is unavailable. Try reloading.'}</p>`
      return
    }
    table.innerHTML = `<table><thead><tr><th>#</th><th>Player</th><th>Rank</th><th>Kills</th><th>Deaths</th><th>K/D</th><th>Mines<span> placed</span></th></tr></thead>
      <tbody>${rows.map(player => `<tr><td>${player.rank}</td>
        <td><a href="${playerPath(player)}">${badge(player.playerRank)}<span>${safe(player.username)}</span></a></td>
        <td>${rankName(player.playerRank)}</td><td>${number(player.kills)}</td><td>${number(player.deaths)}</td><td>${kd(player)}</td>
        <td>${number(player.minesPlaced)}</td></tr>`).join('')}</tbody></table>`
  }
  buttons.forEach(button => button.onclick = () => show(button.dataset.period))
  show('alltime')
  refreshHourly(() => show(selected))
}

function refreshHourly(refresh) {
  const offset = exportGrace + 10000 + Math.random() * 30000
  function schedule() {
    setTimeout(update, hour - (Date.now() - offset) % hour)
  }
  function update() {
    if (document.hidden) {
      document.addEventListener('visibilitychange', update, { once: true })
      return
    }
    loadPlayers()
    refresh()
    schedule()
  }
  schedule()
}

const loadCatalog = () => loadJSON('/assets/garage/catalog.json?v=4').catch(() => ({}))

async function start() {
  const board = location.pathname === '/leaderboard'
  document.querySelector(board ? '#board-link' : '#profile-link').setAttribute('aria-current', 'page')
  if (board) return leaderboard()
  document.body.classList.add('player-page')
  if (location.pathname === '/demo/Perfect') return profile(demo, await loadCatalog())
  main.innerHTML = '<p class="panel note">Loading profile…</p>'
  let name
  try {
    name = location.pathname === '/' ? 'LoveSick' : decodeURIComponent(location.pathname.slice(8))
  } catch {
    name = ''
  }
  const path = `/api/player/${encodeURIComponent(name)}`
  async function refresh() {
    try {
      const [row, catalog] = await Promise.all([loadJSON(path), loadCatalog()])
      profile(livePlayer(row, catalog), catalog)
    } catch (error) {
      const lastUpdate = main.querySelector('.hero time')
      if (lastUpdate && error.cause !== 404) {
        lastUpdate.outerHTML = freshness(Date.parse(lastUpdate.dateTime) / 1000)
        return
      }
      profileSession?.abort()
      const missing = error.cause === 404
      main.innerHTML = `<section class="panel note"><h1>${missing ? 'Player not found' : 'Profiles temporarily unavailable'}</h1>
        <p>${missing ? 'Check the name or search for another player. New accounts appear after the hourly update.' : 'Try again later. You can still browse the mine leaderboard.'}</p>
        <a href="/leaderboard">View leaderboard ${icon('arrow')}</a></section>`
    }
  }
  await refresh()
  refreshHourly(refresh)
}

start()
