const paths = {
  pause: '<path d="M8 5v14m8-14v14" stroke-width="4"/>',
  play: '<path d="M6 4v16l13-8z" fill="currentColor"/>',
  user: '<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2"/>',
  trophy: '<path d="M6 3h12v6a6 6 0 0 1-12 0zm0 2H2v2a5 5 0 0 0 5 5m11-7h4v2a5 5 0 0 1-5 5m-5 3v4m-5 2h10m-8 0 1-2h4l1 2"/>',
  search: '<circle cx="10.5" cy="10.5" r="7.3"/><path d="m16 16 5 5"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><circle cx="5" cy="12" r="3"/><path d="m7.6 10.6 7.8-4.2m0 11.2-7.8-4.2"/>',
  rotate: '<path d="M4 10c-1.3.8-2 1.8-2 3 0 2.8 4.5 5 10 5s10-2.2 10-5c0-1.2-.7-2.2-2-3m-11 5 3 3-3 3"/><path d="m7 6 5-2.5L17 6v5l-5 2.5L7 11zm0 0 5 2.5L17 6m-5 2.5v5"/>',
  garage: '<path d="m2 20 0-13 10-5 10 5v13h-4V10H6v10zm4-6h12M6 18h12"/>',
  supplies: '<path d="m12 2 9 5v10l-9 5-9-5V7L12 2zm0 10 9-5m-9 5L3 7m9 5v10M7.5 4.5l9 5v4"/>',
  kills: '<circle cx="12" cy="12" r="8"/><path d="M12 1v5m0 12v5M1 12h5m12 0h5"/><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/>',
  deaths: '<path d="M8 21h8a1 1 0 0 0 1-1v-3.1a8.6 8.6 0 1 0-10 0V20a1 1 0 0 0 1 1zm2.5-2.8V21m3-2.8V21"/><g fill="currentColor" stroke="none"><circle cx="8.5" cy="11.5" r="2.1"/><circle cx="15.5" cy="11.5" r="2.1"/><path d="m12 14-1.5 2.5h3z"/></g>',
  ratio: '<path d="m2 16 7-7 4 4 8-8m-6 0h6v6M4 21h16"/>',
  crystals: '<path d="m2 9 5-6h10l5 6-10 12zM2 9h20M12 3 8 9l4 12 4-12-4-6"/>',
  gold: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M7 4v5m10-5v5m-5 2 3 3-3 3-3-3z"/>',
  time: '<circle cx="12" cy="12" r="9.5"/><path d="M12 6v6l4 2.5"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  mines: '<path d="M3 12c0-2 4-4 9-4s9 2 9 4v4c0 2-4 4-9 4s-9-2-9-4zm0 0c0 2 4 4 9 4s9-2 9-4M7 8v-2c0-3 10-3 10 0v2c0 3-10 3-10 0z"/>',
}

export function icon(name) {
  return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`
}
