import {STORAGE_KEY, normalizeStations, normalizeStation, countryLabel, searchParams, filterStations, stationFilter, broadcastMHz, exportCollection, importCollection, csvCollection, webURL} from './model.mjs';
import {Directory} from './api.mjs';
const $ = id => document.getElementById(id);
const fields = ['name','countrycode','language','tag','state','codec','bitrateMin'];
let config, directory, retained = [], capture, live = [], saved = [], view = 'shelf', active = null;
let liveInput = null, nextOffset = 0, hasMore = false, busy = false, fetchedAt = '', liveServer = '';
const el = (tag, text, className) => { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; if (className) node.className = className; return node; };
const link = (text, href) => { const node = el('a', text); node.href = href; node.target = '_blank'; node.rel = 'noopener noreferrer'; return node; };
const date = value => Number.isFinite(Date.parse(value)) ? new Intl.DateTimeFormat('en-CA', {dateStyle:'medium', timeStyle:'short', timeZone:'UTC'}).format(new Date(value)) + ' UTC' : 'date not supplied';
function status(text = '', error = false) { $('status').textContent = text; $('status').className = error ? 'error' : ''; }
function input() { return {...Object.fromEntries(fields.map(k => [k, $(k).value])), hidebroken:$('hidebroken').checked}; }
function applyPreset(preset) { for (const name of fields) $(name).value = preset[name] || (name === 'bitrateMin' ? '0' : ''); }
function persist() {
  try {
    if ($('remember').checked) localStorage.setItem(STORAGE_KEY, exportCollection(saved));
    else localStorage.removeItem(STORAGE_KEY);
  } catch { $('remember').checked = false; status('Browser storage is unavailable. Your collection remains in this tab; export JSON to keep a copy.', true); }
}
function restore() {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    if (text) { saved = importCollection(text); $('remember').checked = true; }
  } catch { status('A saved collection could not be read. You can import a previously exported JSON file.', true); }
}
function saveStation(station) {
  const exists = saved.some(s => s.stationuuid === station.stationuuid);
  if (exists) saved = saved.filter(s => s.stationuuid !== station.stationuuid);
  else {
    if (saved.length >= 500) { status('This collection holds up to 500 stations. Export it before starting another.', true); return; }
    saved.push(station);
  }
  persist(); render();
  status(exists ? `${station.name} removed from your collection.` : `${station.name} added to your collection${$('remember').checked ? ' on this device' : ' for this tab'}.`);
}
function recordClick(station) {
  directory.click(station.stationuuid).catch(error => { status(`Playback and directory availability are separate. The listening click could not be recorded: ${error.message}`, true); });
}
const audio = $('audio');
let phase = 'idle', attempt = 0, trigger = null;
function updateButton(button) {
  const here = button.dataset.id === active?.stationuuid;
  const playing = here && ['playing','connecting'].includes(phase);
  const action = playing ? 'Pause' : here && phase === 'paused' ? 'Resume' : 'Play';
  button.classList.toggle('tuned', here);
  button.querySelector('.symbol').textContent = playing ? 'Ⅱ' : '▶︎';
  button.querySelector('.verb').textContent = action;
  if (!button.querySelector('.tune-name')) button.setAttribute('aria-label', action+' '+button.dataset.name);
}
function showPhase(next,label,message) {
  phase = next;
  $('player-label').textContent = label;
  $('playing-status').textContent = message;
  document.querySelectorAll('button.play').forEach(updateButton);
}
function stop() {
  attempt++;
  active = null;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  showPhase('idle','','');
  if ($('player').contains(document.activeElement)) {
    const back = trigger?.isConnected ? trigger : $('quick-station');
    back.focus({preventScroll:true});
  }
  $('player').hidden = true;
  $('stop').disabled = true;
  $('player-home').hidden = true;
}
function failed() {
  showPhase('failed','STREAM UNAVAILABLE',active?.homepage
    ? 'Try Play again, open the station website or choose another station.'
    : 'Try Play again or choose another station. This stream may be offline or unavailable in your browser.');
}
function play(station,button) {
  const url = webURL(station.url_resolved, true);
  if (!url) return;
  trigger = button;
  const ticket = ++attempt;
  const same = active?.stationuuid === station.stationuuid && audio.getAttribute('src') === url;
  if (same && ['connecting','playing'].includes(phase)) {
    audio.pause();
    showPhase('paused','PAUSED','Press Resume or use the player. Stop disconnects the stream.');
    return;
  }
  if (!same || phase !== 'paused') {
    audio.pause();
    audio.src = url;
  }
  active = station;
  $('player').hidden = false;
  $('playing-title').textContent = station.name;
  $('stop').disabled = false;
  $('player-home').hidden = !station.homepage;
  if (station.homepage) $('player-home').href = station.homepage;
  showPhase('connecting','TUNING IN','Connecting directly to the station…');
  try {
    audio.play()?.catch(() => {if (ticket===attempt && phase!=='paused') failed();});
  } catch { failed(); }
}
audio.addEventListener('play', () => { if (active) recordClick(active); });
audio.addEventListener('playing', () => { if (active) showPhase('playing','NOW LISTENING','Live radio · Stop disconnects the stream.'); });
audio.addEventListener('waiting', () => { if (active && !audio.paused) showPhase('connecting','TUNING IN','Buffering…'); });
audio.addEventListener('pause', () => { if (active && audio.paused && !audio.error && !audio.ended && phase!=='failed') showPhase('paused','PAUSED','Press Resume or use the player. Stop disconnects the stream.'); });
audio.addEventListener('ended', () => { if (active) showPhase('ended','STREAM ENDED','Press Play again to reconnect.'); });
audio.addEventListener('error', () => { if (active && audio.error) failed(); });
$('stop').addEventListener('click', stop);
function listenControl(station,feature) {
  if (webURL(station.url_resolved, true)) {
    const button = el('button', undefined, 'play');
    button.type = 'button';
    button.dataset.id = station.stationuuid;
    button.dataset.name = feature?.title || station.name;
    const icon = el('span','▶︎','symbol');
    icon.setAttribute('aria-hidden','true');
    button.append(icon);
    if (feature) {
      const text = el('span',undefined,'tune-name');
      text.append(el('strong',feature.title),el('small',feature.detail));
      button.append(text);
    }
    button.append(el('span','Play','verb'));
    updateButton(button);
    button.addEventListener('click', () => play(station,button));
    return button;
  }
  const external = link('Open stream ↗', station.url_resolved);
  external.addEventListener('click', () => recordClick(station));
  return external;
}
function prepareStationPicker() {
  const picker = $('quick-station');
  if (!retained.length) {
    picker.replaceChildren(new Option('No stations in this edition'));
    return;
  }
  const https = retained.filter(s=>webURL(s.url_resolved,true));
  const external = retained.filter(s=>!webURL(s.url_resolved,true));
  picker.replaceChildren();
  for(const [label,list] of [['Play on this page',https],['Open in another tab',external]]) {
    if(!list.length)continue;
    const group = el('optgroup');group.label = label;
    for(const station of list)group.append(new Option([station.name,countryLabel(station.countrycode)].filter(Boolean).join(' · '),station.stationuuid));
    picker.append(group);
  }
  const picks = new Map();
  for(const feature of config.listenNow || []) {
    const station = https.find(s=>s.stationuuid===feature.id);
    if(station)picks.set(station,feature);
  }
  for(const station of https.filter(s=>s.codec==='MP3').concat(https)) {
    if(picks.size>=4)break;
    if(!picks.has(station))picks.set(station,{title:station.name,detail:countryLabel(station.countrycode)});
  }
  for(const [station,feature] of picks)$('picks').append(listenControl(station,feature));
  $('tuner').hidden = !picks.size;
  if(picks.size)picker.value = picks.keys().next().value.stationuuid;
  picker.disabled = false;
  function selectStation() {
    const station = retained.find(row => row.stationuuid === picker.value);
    $('quick-listen').replaceChildren(listenControl(station));
  }
  selectStation();
  picker.addEventListener('change', selectStation);
  $('picks').addEventListener('click',event=>{
    const button=event.target.closest('button.play');
    if(button){picker.value=button.dataset.id;selectStation();}
  });
}
function card(station, index) {
  const node = el('article', undefined, 'station');
  const top = el('div', undefined, 'station-top');
  top.append(el('span', String(index + 1).padStart(2,'0') + ' / AIRWAVES', 'station-number'), el('span', countryLabel(station.countrycode), 'station-place'));
  node.append(top, el('h3', station.name), el('p', [station.state,station.language || 'Language unlisted'].filter(Boolean).join(' · '), 'station-language'));
  const tags = el('div', undefined, 'station-tags');
  const values = station.tags.split(',').map(t => t.trim()).filter(Boolean);
  for (const value of values.slice(0,4)) tags.append(el('span', value));
  if (!values.length) tags.append(el('span', 'Genre unlisted'));
  node.append(tags);
  const secure = !!webURL(station.url_resolved, true);
  if (!secure) node.append(el('p','HTTP stream · opens outside this page', 'http-note'));
  else if (station.hls) node.append(el('p', 'HLS stream · browser support varies', 'http-note'));
  const foot = el('div', undefined, 'station-foot');
  foot.append(el('span', [station.codec || 'Unknown codec', station.bitrate ? `${station.bitrate} kbps` : 'Bitrate unlisted'].join(' / '), 'stream-tech'));
  foot.append(listenControl(station));
  node.append(foot);
  const actions = el('div', undefined, 'station-actions');
  const isSaved = saved.some(s => s.stationuuid === station.stationuuid);
  const saveLabel = isSaved ? 'In my stations' : 'Add to my stations';
  const save = el('button', undefined, 'save');
  const saveIcon = el('span', isSaved ? '✓ ' : '+ '); saveIcon.setAttribute('aria-hidden', 'true');
  save.append(saveIcon, document.createTextNode(saveLabel));
  save.setAttribute('aria-pressed', String(isSaved));
  save.setAttribute('aria-label', `${saveLabel}: ${station.name}${isSaved ? '; remove from my stations' : ''}`);
  save.addEventListener('click', () => saveStation(station)); actions.append(save);
  if (station.homepage) actions.append(link('Station website ↗', station.homepage));
  node.append(actions);
  const details = el('details'); details.append(el('summary', 'Directory evidence'));
  details.append(el('p', `Last provider check: ${date(station.lastchecktime_iso8601)}. ${station.lastcheckok ? 'Passed at that time.' : 'Not marked as passed.'} This is not a live check.`));
  details.append(el('p', 'Station ID: ' + station.stationuuid));
  details.append(link('View Radio Browser record ↗', `https://www.radio-browser.info/history/${station.stationuuid}`));
  const stream = el('p', 'Reported stream: ' + station.url_resolved); details.append(stream); node.append(details);
  return node;
}
function sourceRows() { return view === 'shelf' ? retained : view === 'saved' ? saved : live; }
function visibleRows() {
  const matches = stationFilter($('local-filter').value);
  const rows = filterStations(sourceRows(), {httpsOnly:$('httpsOnly').checked}).filter(matches);
  const byName = (a,b) => a.name.localeCompare(b.name, 'en', {numeric:true});
  switch ($('order').value) {
    case 'name': return rows.sort(byName);
    case 'country': return rows.sort((a,b) => countryLabel(a.countrycode).localeCompare(countryLabel(b.countrycode), 'en') || byName(a,b));
    case 'rate': return rows.sort((a,b) => (b.bitrate || 0) - (a.bitrate || 0) || byName(a,b));
    default: return rows;
  }
}
function render() {
  const rows = visibleRows();
  $('saved-count').textContent = saved.length;
  $('result-count').textContent = rows.length;
  const frequency = broadcastMHz($('local-filter').value);
  const link = $('frequency-link');
  link.hidden = frequency === null;
  if (frequency === null) link.removeAttribute('href');
  else {
    link.href = '/spectrum-explorer/?mhz=' + frequency + '#lookup';
    const display = frequency < 2 ? Number((frequency * 1000).toFixed(3)) + ' kHz' : frequency + ' MHz';
    link.textContent = 'See the Canadian frequency band for ' + display + ' in Spectrum Explorer →';
  }
  for (const [id, tab] of [['show-shelf','shelf'],['show-live','live'],['show-saved','saved']]) {
    $(id).classList.toggle('active', view === tab); $(id).setAttribute('aria-pressed', String(view === tab));
  }
  $('collection-tools').hidden = view !== 'saved';
  $('results-heading').textContent = view === 'shelf' ? 'A place to start' : view === 'saved' ? 'Your listening collection' : 'Search results';
  $('capture-note').textContent = view === 'shelf' ? `Starter list saved ${date(capture?.capturedAt)}. Availability may have changed.` : view === 'saved' ? `${saved.length} saved station${saved.length === 1 ? '' : 's'}. ${$('remember').checked ? 'Remembered on this device.' : 'Kept in this tab only.'}` : fetchedAt ? `Directory metadata fetched ${date(fetchedAt)} from ${new URL(liveServer).hostname}. Original order follows directory clicks. Sorting applies to loaded stations.` : 'Search for any station, country, language or tag above.';
  $('stations').replaceChildren(...rows.map(card));
  $('empty').hidden = rows.length !== 0;
  $('empty-copy').textContent = view === 'saved' && !saved.length ? 'Add stations from a search or the starter stations. Import a Stream Atlas JSON export to bring a collection with you.' : view === 'live' && !fetchedAt ? 'Use the search above to explore Radio Browser’s wider directory.' : view === 'shelf' ? 'This is a small saved selection. Clear a filter or search the wider directory above for more stations.' : 'Try fewer filters, or search the directory for a different place or sound.';
  $('load-more').hidden = view !== 'live' || !hasMore;
  $('export-json').disabled = saved.length === 0; $('export-csv').disabled = saved.length === 0;
  $('clear-saved').disabled = saved.length === 0;
}
async function search(more = false) {
  if (busy) return;
  let nextInput, params;
  try { nextInput = more ? liveInput : input(); params = searchParams(nextInput, config.pageSize, more ? nextOffset : 0); }
  catch(error) { status(error.message, true); return; }
  busy = true; $('search-button').disabled = true; $('load-more').disabled = true;
  status('Finding stations in Radio Browser…');
  try {
    const result = await directory.search(params);
    live = more ? normalizeStations([...live,...result.stations], 1000) : result.stations;
    liveInput = nextInput; nextOffset = (more ? nextOffset : 0) + result.rawCount; hasMore = result.rawCount === Number(params.get('limit')) && live.length < 1000;
    fetchedAt = new Date().toISOString(); liveServer = result.server; view = 'live'; $('local-filter').value = ''; render();
    status(`${result.stations.length} usable station records returned${result.rawCount !== result.stations.length ? ` from ${result.rawCount} directory records` : ''}. Choose Play to listen here or Open stream for an external player.`);
    if(!more){$('results-heading').tabIndex=-1;$('results-heading').focus();$('results-heading').scrollIntoView({block:'start'});}
  } catch(error) { status(error.message, true); $('status').scrollIntoView({block:'center'}); }
  finally { busy = false; $('search-button').disabled = false; $('load-more').disabled = false; }
}
function download(text, name, type) {
  const url = URL.createObjectURL(new Blob([text], {type})); const a = el('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$('search').addEventListener('submit', event => { event.preventDefault(); search(); });
$('load-more').addEventListener('click', () => search(true));
for (const [id, tab] of [['show-shelf','shelf'],['show-live','live'],['show-saved','saved']]) $(id).addEventListener('click', () => { view = tab; $('local-filter').value = ''; render(); status(); });
$('order').addEventListener('change', render);
$('httpsOnly').addEventListener('change', render); $('local-filter').addEventListener('input', render);
$('remember').addEventListener('change', () => { persist(); render(); });
$('export-json').addEventListener('click', () => download(exportCollection(saved), 'streamatlas-stations.json', 'application/json'));
$('export-csv').addEventListener('click', () => download(csvCollection(saved), 'streamatlas-stations.csv', 'text/csv;charset=utf-8'));
$('clear-saved').addEventListener('click', () => { saved = []; $('remember').checked = false; persist(); render(); status('Collection cleared from this tab and this device. Downloaded copies are unchanged.'); });
$('import-json').addEventListener('change', async event => {
  const file = event.target.files[0]; if (!file) return;
  try {
    if (file.size > 2_000_000) throw new Error('Choose a station file smaller than 2 MB.');
    const imported = importCollection(await file.text());
    const merged = normalizeStations([...saved,...imported], 1000);
    if (merged.length > 500) throw new Error('The combined collection would exceed 500 stations. Export and clear it before importing another.');
    saved = merged; persist(); render(); status(`${imported.length} station records imported. Existing stations were matched by their directory ID.`);
  } catch(error) { status(error.message, true); }
  finally { event.target.value = ''; }
});
async function start() {
  try {
    const responses = await Promise.all([fetch('./config.json'),fetch('./data/stations.json')]);
    if (responses.some(r => !r.ok)) throw new Error('Local station files could not be loaded. Please refresh the page.');
    [config,capture] = await Promise.all(responses.map(r => r.json()));
    directory = new Directory(config); retained = normalizeStations(capture.stations);
    $('countrycode').value = config.defaultCountry || '';
    for (const code of config.countrySuggestions) { const option = el('option', countryLabel(code)); option.value = code; $('countries').append(option); }
    for (const preset of config.presets) { const button = el('button', preset.label); button.addEventListener('click', () => { applyPreset(preset); search(); }); $('presets').append(button); }
    prepareStationPicker(); restore(); render();
  } catch(error) { status(error.message, true); $('quick-station').replaceChildren(new Option('Stations unavailable')); $('search-button').disabled = true; $('capture-note').textContent = 'The local starting collection is unavailable. You can still open Radio Browser directly.'; }
}
start();
