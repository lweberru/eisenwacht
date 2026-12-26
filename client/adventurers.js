const root = document.querySelector('#abenteurer')
const en = document.documentElement.lang === 'en'
const lang = en ? 'en' : 'de'
const l = (de,english) => en ? english : de
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const num = n => n.toLocaleString(lang)
const clock = at => new Date(at).toLocaleTimeString(lang,{hour:'2-digit',minute:'2-digit',hour12:false})
const labels = {
  explorer:l('Entdecker','Explorer'), gatherer:l('Sammler','Gatherer'), hunter:l('Jäger','Hunter'),
  mage:l('Magier','Mage'), maker:l('Handwerker','Artisan'), good:l('Gut','Good'),
  neutral:'Neutral', evil:l('Böse','Evil'), sleep:l('Schläft','Asleep'), fight:l('Im Kampf','Fighting'),
  recover:l('Erholt sich','Recovering'), jail:l('In Haft','In custody'), travel:l('Unterwegs','Travelling'),
  inn:l('Im Wirtshaus','At the inn'), recruit:l('Sucht Verstärkung','Seeking allies'),
  follow:l('In Begleitung','Travelling with others'), rest:l('Rastet','Resting'), craft:l('Arbeitet an Ausrüstung','Making equipment'),
  shop:l('Handelt','Trading'), quest:l('Auf einem Auftrag','On a quest'), gather:l('Sammelt Vorräte','Gathering supplies'),
  courage:l('Mut','Courage'), helpful:l('Hilfsbereitschaft','Helpfulness'), greed:l('Gier','Greed'),
  loyalty:l('Loyalität','Loyalty'), ambition:l('Ehrgeiz','Ambition'), social:l('Geselligkeit','Sociability'),
  grudge:l('Nachtragendheit','Resentment'), curiosity:l('Neugier','Curiosity'), patience:l('Geduld','Patience'),
  risk:l('Risikofreude','Risk taking'),
}
const storageKey = 'ew.adventurers.stars'
const stars = new Set()
try {
  const saved = JSON.parse(localStorage.getItem(storageKey))
  if (Array.isArray(saved)) for (const id of saved) if (/^[0-9a-f]{20}$/.test(id)) stars.add(id)
} catch {}
let data, onlyStars = false
root.innerHTML = `
  <small class="av-kicker">${l('KI-Figuren · Diese Spielwelt','AI characters · This world')}</small>
  <h2 id="adventurers-title">${l('Die Abenteurer von Eichenwacht','The adventurers of Eichenwacht')}</h2>
  <p>${l('Begleite die KI-Abenteurer auf ihren Wegen. Mit dem Stern merkst du dir deine Favoriten in diesem Browser.',
    'Follow the adventures of AI characters. Use the star to save favourites in this browser.')}</p>
  <div class="av-toolbar">
    <button class="btn btn-sm" data-filter aria-pressed="false"></button>
    <small role="status"></small>
  </div>
  <div class="av-summary"></div><div class="av-cards"></div>`
const status = root.querySelector('[role=status]')
const filter = root.querySelector('[data-filter]')
const cards = root.querySelector('.av-cards')
const topTrait = a => Object.keys(a.traits).sort((x,y)=>a.traits[y]-a.traits[x])[0]
function card(a) {
  const fav = stars.has(a.id), g = a.goal, tr = topTrait(a)
  return `<article class="av-card">
    <header>
      <span class="av-face" style="background-position:${a.face%6*20}% ${Math.floor(a.face/6)*100/3}%" aria-hidden="true"></span>
      <div><h3>${esc(a.name)}</h3><span>${labels[a.profile]} · ${labels[a.ethic]}</span></div>
      <button data-star="${a.id}" aria-label="${l('Favorit','Favourite')} · ${esc(a.name)}" aria-pressed="${fav}">${fav?'★':'☆'}</button>
    </header>
    <strong class="av-status ${a.awake?'awake':''}">${esc(labels[a.activity] || a.activity)}${a.party?' · '+l('Im Team','In a party'):''}</strong>
    <span>${esc(a.weapon)} · Karma ${num(a.karma)}</span>
    <span>${labels[tr]} ${a.traits[tr]}/5</span>
    <div class="av-goal">${g?`<span>${l('Ziel','Goal')} · ${esc(g.label)}</span><b>${num(g.value)} / ${num(g.target)}</b>
      <progress value="${g.value}" max="${g.target}" aria-label="${esc(g.label)}"></progress>`:l('Wählt beim Aufwachen ein Ziel','Chooses a goal on waking')}</div>
  </article>`
}

function render() {
  const focused = document.activeElement?.dataset.star
  const fav = a => stars.has(a.id)
  const list = (data?.list || []).filter(a=>!onlyStars || fav(a)).sort((a,b)=>
    Number(fav(b))-Number(fav(a)) || Number(b.awake)-Number(a.awake) || a.name.localeCompare(b.name,lang))
  filter.textContent = '★ '+l('Nur Favoriten','Favourites only')+' · '+(data?.list || []).filter(fav).length
  filter.setAttribute('aria-pressed',String(onlyStars))
  if (!data) return
  const total = key => list.reduce((n,a)=>n+a.today[key],0)
  const awake = list.filter(a=>a.awake).length
  const stats = [[awake,l('Wach','Awake')],[list.length-awake,l('Schlafen','Asleep')],
    [list.filter(a=>a.fighting).length,l('Im Kampf','Fighting')],[list.filter(a=>a.party).length,l('Im Team','In parties')],
    [total('orders'),l('Aufträge heute','Orders today')],[total('gains'),l('Ränge heute','Ranks today')],
    [total('losses'),l('Niederlagen heute','Defeats today')]]
  root.querySelector('.av-summary').innerHTML = list.length ? stats.map(([n,s])=>`<div><b>${num(n)}</b>${s}</div>`).join('') : ''
  cards.innerHTML = list.map(card).join('') || `<p>${onlyStars?l('Keine Favoriten sichtbar. Schalte den Filter aus und tippe auf einen Stern.','No favourites visible. Turn off the filter and tap a star.'):l('Noch keine KI-Abenteurer in dieser Welt.','No AI adventurers in this world yet.')}</p>`
  if (focused) (cards.querySelector('[data-star="'+focused+'"]') || filter).focus({preventScroll:true})
}
cards.addEventListener('click',event=>{
  const id = event.target.closest('[data-star]')?.dataset.star
  if (!id) return
  if (stars.has(id)) stars.delete(id)
  else stars.add(id)
  try { localStorage.setItem(storageKey,JSON.stringify([...stars])) }
  catch { status.textContent = l('Favoriten nur bis zum Neuladen gespeichert.','Favourites saved until reload only.') }
  render()
})
filter.onclick = () => { onlyStars = !onlyStars; render() }
render()
let next = 0, pending = false, timer
async function refresh() {
  if (pending || document.hidden) return
  clearTimeout(timer)
  if (next > Date.now()) {
    timer = setTimeout(refresh,next-Date.now())
    return
  }
  pending = true
  const controller = new AbortController()
  const timeout = setTimeout(()=>controller.abort(),12000)
  try {
    const res = await fetch('/api/adventurers?lang='+lang,{signal:controller.signal})
    if (!res.ok) throw Error()
    data = await res.json()
    render()
    status.textContent = l('Stand ','Updated ')+clock(data.at)+l(' · Tageswechsel 00:00 UTC',' · Days start at 00:00 UTC')
  } catch {
    status.textContent = l('Aktualisierung fehlgeschlagen','Update failed') + (data?' · '+clock(data.at):'')
  } finally {
    pending = false
    clearTimeout(timeout)
    next = Date.now()+60000
    timer = setTimeout(refresh,60000)
  }
}
document.addEventListener('visibilitychange',refresh)
refresh()
