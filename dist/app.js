import { createScene } from './scene.js';
import { makeWorkbook, readSpreadsheet } from './sheet.js';
import { rooms, programs, initialState, withUpdatedExamples, findLocation, locationPath, headerNames, materialKey, planImport } from './data.js';

const $ = id => document.getElementById(id);
const safe = input => String(input ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const fmt = Intl.NumberFormat('ko-KR', { maximumFractionDigits: 9 });
const cacheKey = 'lab-material-locator-v1';
const hosted = Boolean(document.querySelector('meta[name="hosted-site"]'));
const newId = () => crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
let state = initialState(), revision = 0, busy = false, ready = !hosted;
let program = programs[0];
let roomId = 'prep', locationId = 'P-A1', query = '', editing, worksheets = [], preview, fileChange = 0;
let toastTimer;
const scene = createScene($('scene'), changeLocation);
$('program-tabs').innerHTML = programs.map(({ id, name }) =>
  '<button type="button" class="program-button" data-program="' + id + '" aria-pressed="false">' + name + '</button>').join('');
const programButtons = [...$('program-tabs').querySelectorAll('[data-program]')];
const roomChoices = [...rooms, { id: 'other', name: '별도 보관' }];
$('room-tabs').innerHTML = roomChoices.map(({ id, name, prefix }) =>
  '<button type="button" class="room-button" data-room="' + id + '" aria-pressed="false">' +
  (prefix ? '<span class="room-code">' + prefix + '</span> ' : '') + name + '</button>').join('');
const roomButtons = [...$('room-tabs').querySelectorAll('[data-room]')];

function toast(text) {
  $('toast').textContent = text;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4800);
}

async function loadState() {
  if (!hosted) {
    try {
      const saved = JSON.parse(localStorage.getItem(cacheKey));
      if (saved?.materials && saved?.history) state = withUpdatedExamples(saved);
    } catch { toast('기존 재고를 읽을 수 없습니다. 브라우저 저장 설정을 확인하세요.'); }
    render();
    return;
  }
  try {
    const response = await fetch('/api/inventory', { cache: 'no-store' });
    if (!response.ok) throw new Error();
    const result = await response.json();
    if (result.state) state = withUpdatedExamples(result.state);
    revision = result.revision;
    ready = true;
  } catch {
    toast('저장 서버에 연결할 수 없습니다. 새로고침한 뒤 다시 시도하세요.');
  }
  render();
}

async function save(next) {
  if (!ready) throw new Error('저장 서버에 연결한 다음 다시 저장하세요.');
  if (busy) throw new Error('이전 저장이 진행 중입니다.');
  if (next.materials.length > 5000) throw new Error('재고는 최대 5,000개 항목까지 등록할 수 있습니다.');
  next = { ...next, exampleRevision: state.exampleRevision };
  busy = true;
  try {
    if (hosted) {
      const response = await fetch('/api/inventory', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: next, revision })
      });
      if (response.status === 409) {
        await loadState();
        throw new Error('다른 변경 사항을 불러왔습니다. 새 재고를 확인한 뒤 다시 시도하세요.');
      }
      if (response.status === 413) throw new Error('저장 한도를 초과했습니다. 전체 재고의 긴 메모를 줄이거나 재고 일부를 정리한 뒤 다시 시도하세요.');
      if (!response.ok) throw new Error('서버에 저장하지 못했습니다. 잠시 뒤 다시 시도하세요.');
      revision = (await response.json()).revision;
    } else {
      try { localStorage.setItem(cacheKey, JSON.stringify(next)); }
      catch { throw new Error('브라우저 저장 공간을 확인한 뒤 다시 시도하세요.'); }
    }
    state = next;
    render();
  } finally { busy = false; }
}

function newHistory(type, text, detail = '') {
  return [{ type, text, detail, date: new Date().toISOString() }, ...state.history].slice(0, 250);
}

function canEdit() {
  if (!ready) toast('저장 서버 연결이 필요합니다.');
  return ready;
}

function changeLocation(id) {
  const nextRoom = findLocation(id)?.room ?? 'other';
  if (!program.roomIds.includes(nextRoom)) program = programs.find(option => option.roomIds.includes(nextRoom));
  if (roomId !== nextRoom) {
    roomId = nextRoom;
    scene.camera('reset');
  }
  locationId = id;
  renderMap();
}

function selectProgram(id) {
  const next = programs.find(option => option.id === id);
  if (!next || next === program) return;
  program = next;
  if (program.roomIds.includes(roomId)) renderMap();
  else selectRoom(program.roomIds[0]);
}

function selectRoom(id) {
  if (roomId === id) return;
  roomId = id;
  locationId = id === 'other' ? otherLocations()[0] ?? '' : rooms.find(room => room.id === id).groups[0][0].id;
  scene.camera('reset');
  renderMap();
}

function otherLocations() {
  return [...new Set(state.materials.map(item => item.location).filter(location => !findLocation(location)))].sort((a, b) => a.localeCompare(b, 'ko'));
}

function render() {
  renderSearch();
  renderMap();
  $('clear-samples').hidden = !state.materials.some(item => item.sample);
}

function renderMap() {
  const room = rooms.find(candidate => candidate.id === roomId);
  const isOther = roomId === 'other';
  const extras = otherLocations();
  if (isOther && !extras.includes(locationId)) locationId = extras[0] ?? '';
  for (const button of programButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.program === program.id));
  }
  for (const button of roomButtons) {
    const id = button.dataset.room;
    button.hidden = !program.roomIds.includes(id) || (id === 'other' && !extras.length && !isOther);
    button.setAttribute('aria-pressed', String(id === roomId));
  }
  $('room-title').textContent = room?.name ?? '별도 보관';
  $('room-description').textContent = isOther ? '보관 위치를 선택하세요.' : '지도에서 서랍을 클릭하세요.';
  $('viewport').hidden = isOther;
  if (room) scene.show(room, locationId);
  const choices = $('extra-locations');
  choices.hidden = !isOther || !extras.length;
  choices.innerHTML = isOther ? extras.map(id => '<button type="button" class="chip" data-location="' + safe(id) +
    '" aria-pressed="' + String(id === locationId) + '">' + safe(id) + '</button>').join('') : '';
  const point = findLocation(locationId);
  const path = point && room
    ? '<span class="room-code">' + room.prefix + '</span> ' + safe(room.name) + ' › ' + safe(point.name)
    : safe(locationId ? locationPath(locationId) : '별도 보관');
  const related = state.materials.filter(item => item.location === locationId);
  $('drawer-detail').innerHTML = '<div class="detail-head"><p class="path">' + path +
    '</p><h2>' + safe(point ? point.id + ' 서랍' : locationId || '보관 위치 없음') + '</h2><span class="count">재료 ' + related.length +
    '개</span></div><div class="detail-list">' + (related.length ? related.map(item => '<div class="detail-item"><div><strong>' + safe(item.name) +
    '</strong><span class="item-meta">' + safe([item.spec, item.note, item.sample ? '예시 재료' : ''].filter(Boolean).join(' · ')) +
    '</span></div><div class="item-qty">' + fmt.format(item.qty) + ' ' + safe(item.unit) + '<br><button type="button" class="item-edit" data-edit="' +
    safe(item.id) + '">수정</button></div></div>').join('') : '<p class="empty">등록된 재료가 없습니다.</p>') +
    '</div><div class="detail-foot"><button type="button" class="button secondary" data-add-here>이 위치에 재료 등록</button></div>';
}

function renderSearch() {
  const box = $('search-results');
  box.hidden = !query;
  if (!query) return;
  const terms = query.toLocaleLowerCase().split(/\s+/);
  const hits = state.materials.filter(item => {
    const target = [item.name, item.spec, item.location, locationPath(item.location), item.note].join(' ').toLocaleLowerCase();
    return terms.every(term => target.includes(term));
  });
  box.innerHTML = '<div class="results-head"><h2>검색 결과 <small>(' + hits.length + ')</small></h2><button type="button" class="text-button" data-clear>닫기</button></div>' +
    (hits.length ? '<ul class="results-list">' + hits.map(item => '<li><button type="button" data-location="' + safe(item.location) + '"><strong>' +
      safe(item.name) + (item.spec ? ' <small>' + safe(item.spec) + '</small>' : '') + '</strong><small>' + safe(locationPath(item.location)) +
      ' · ' + fmt.format(item.qty) + ' ' + safe(item.unit) + '</small><span class="result-link">위치 보기</span></button></li>').join('') + '</ul>'
      : '<p class="empty">검색어와 일치하는 재료가 없습니다.</p>');
}

function table(headers, contents) {
  return '<div class="table-wrap"><table><thead><tr>' + headers.map(title => '<th scope="col">' + safe(title) + '</th>').join('') +
    '</tr></thead><tbody>' + contents + '</tbody></table></div>';
}

const form = $('item-form');
function locationField() {
  const field = $('new-location-field');
  field.hidden = form.elements.location.value !== '__new';
  form.elements.newLocation.required = !field.hidden;
}

function openItem(id, defaultLocation = '') {
  if (!canEdit()) return;
  editing = id ? state.materials.find(material => material.id === id) : undefined;
  form.reset();
  const dropdown = form.elements.location;
  dropdown.innerHTML = '<option value="">보관 위치 선택</option>' + rooms.map(room => '<optgroup label="' + room.name + '">' +
    room.groups.flat().map(point => '<option value="' + point.id + '">' + point.id + ' · ' + point.name + '</option>').join('') + '</optgroup>').join('') +
    otherLocations().map(value => '<option value="' + safe(value) + '">' + safe(value) + '</option>').join('') +
    '<option value="__new">새 보관 위치 입력</option>';
  dropdown.value = editing?.location ?? defaultLocation;
  for (const field of ['name', 'spec', 'qty', 'unit', 'note']) if (editing) form.elements[field].value = editing[field];
  locationField();
  $('item-error').textContent = '';
  $('item-title').textContent = editing ? '재료 수정' : '재료 등록';
  $('remove-item').hidden = !editing;
  $('item-dialog').showModal();
}

form.elements.location.addEventListener('change', locationField);
form.addEventListener('submit', async event => {
  event.preventDefault();
  const values = new FormData(form);
  const raw = String(values.get('location') === '__new' ? values.get('newLocation') : values.get('location')).trim();
  const item = {
    id: editing?.id ?? newId(), name: String(values.get('name')).trim(), spec: String(values.get('spec')).trim(),
    qty: Number(values.get('qty')), unit: String(values.get('unit')).trim(),
    location: findLocation(raw)?.id ?? raw, note: String(values.get('note')).trim()
  };
  if (editing?.sample) item.sample = true;
  const error = $('item-error');
  error.textContent = '';
  if (!item.name || !item.location || item.location === '__new') { error.textContent = '재료명과 보관 위치를 입력하세요.'; return; }
  if (editing && !state.materials.some(existing => existing.id === editing.id)) { error.textContent = '다른 곳에서 삭제된 재료입니다.'; return; }
  if (state.materials.some(existing => existing.id !== item.id && materialKey(existing) === materialKey(item))) {
    error.textContent = '같은 위치에 동일한 재료명과 규격이 이미 등록되어 있습니다.';
    return;
  }
  const type = !editing ? '등록' : editing.location === item.location ? '수정' : '위치 이동';
  let detail = locationPath(item.location);
  if (type === '위치 이동') detail = locationPath(editing.location) + ' → ' + detail;
  if (editing && editing.qty !== item.qty) detail += ' · 수량 ' + fmt.format(editing.qty) + ' → ' + fmt.format(item.qty);
  $('submit-item').disabled = true;
  try {
    await save({
      materials: editing ? state.materials.map(existing => existing.id === item.id ? item : existing) : [...state.materials, item],
      history: newHistory(type, item.name, detail)
    });
    $('item-dialog').close();
    changeLocation(item.location);
    toast('재료를 저장했습니다.');
  } catch (cause) { error.textContent = cause.message; }
  finally { $('submit-item').disabled = false; }
});

function removeItems(id) {
  const item = state.materials.find(existing => existing.id === id);
  if ((id && !item) || !canEdit()) return;
  const targets = state.materials.filter(existing => id ? existing.id === id : existing.sample);
  if (!targets.length) return;
  const dialog = $('confirm-dialog');
  dialog.returnValue = '';
  $('confirm-title').textContent = item ? '재료 삭제' : '예시 재료 지우기';
  $('confirm-text').textContent = item ? '‘' + item.name + '’을 재고 목록에서 삭제할까요?' : '예시 재료 ' + targets.length + '개를 지울까요?';
  dialog.addEventListener('close', async () => {
    if (dialog.returnValue !== 'remove') return;
    try {
      const ids = new Set(targets.map(target => target.id));
      const history = newHistory('삭제', item?.name ?? '예시 재료', item ? locationPath(item.location) : targets.length + '개 삭제');
      await save({ materials: state.materials.filter(existing => !ids.has(existing.id)), history });
      if (item && $('item-dialog').open) $('item-dialog').close();
      if (!item && worksheets.length) await showImport(Number($('sheet-select').value), ++fileChange);
      toast('재료를 삭제했습니다.');
    } catch (cause) { toast(cause.message); }
  }, { once: true });
  dialog.showModal();
}

function download(rows, filename) {
  const url = URL.createObjectURL(makeWorkbook(rows));
  const link = document.createElement('a');
  link.href = url; link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function resetImport() {
  fileChange++;
  preview = undefined;
  worksheets = [];
  $('import-file').value = '';
  $('filename').textContent = '';
  $('import-error').textContent = '';
  $('sheet-field').hidden = true;
  $('import-preview').innerHTML = '';
  $('apply-import').disabled = true;
}

async function showImport(index, version) {
  preview = undefined;
  $('import-preview').innerHTML = '';
  $('apply-import').disabled = true;
  const rows = await worksheets[index].read();
  if (version !== fileChange) return;
  preview = planImport(rows, state.materials);
  const { plan, errors } = preview;
  const updates = plan.filter(entry => entry.existing).length;
  const contents = plan.slice(0, 20).map(({ line, item, existing }) => '<tr><td>' + line + '</td><td>' + safe(item.name) + '</td><td>' +
    fmt.format(item.qty) + '</td><td>' + safe(locationPath(item.location)) + '</td><td>' + (existing ? '업데이트' : '신규') + '</td></tr>').join('');
  $('import-preview').innerHTML = '<p class="import-summary">신규 ' + (plan.length - updates) + '건 · 업데이트 ' + updates + '건 · 확인 필요 ' + errors.length +
    '건' + (plan.length > 20 ? ' · 처음 20건 표시' : '') + '</p>' +
    (errors.length ? '<ul class="import-issues">' + errors.slice(0, 6).map(e => '<li>' + e.line + '행 ' + safe(e.issue) + '</li>').join('') +
      (errors.length > 6 ? '<li>외 ' + (errors.length - 6) + '건</li>' : '') + '</ul>' : '') +
    (contents ? table(['행','재료명','수량','보관 위치','처리'], contents) : '<p>등록 가능한 행이 없습니다.</p>');
  $('apply-import').disabled = !plan.length || Boolean(errors.length);
  if (errors.length) $('import-error').textContent = '표시된 행을 수정하고 파일을 다시 선택하세요.';
}

$('import-file').addEventListener('change', async () => {
  const file = $('import-file').files[0];
  if (!file) return;
  resetImport();
  const version = fileChange;
  $('filename').textContent = file.name;
  try {
    const parsed = await readSpreadsheet(file);
    if (version !== fileChange) return;
    worksheets = parsed;
    $('sheet-select').innerHTML = worksheets.map((sheet, index) => '<option value="' + index + '">' + safe(sheet.name) + '</option>').join('');
    $('sheet-field').hidden = worksheets.length < 2;
    await showImport(0, version);
  } catch (cause) {
    if (version === fileChange) $('import-error').textContent = cause instanceof RangeError ? '엑셀 파일 구조를 읽을 수 없습니다.' : cause.message;
  }
});

$('sheet-select').addEventListener('change', async event => {
  const version = ++fileChange;
  $('import-error').textContent = '';
  try { await showImport(Number(event.target.value), version); }
  catch (cause) { if (version === fileChange) $('import-error').textContent = cause.message; }
});

$('apply-import').addEventListener('click', async () => {
  if (!preview?.plan.length || preview.errors.length || !canEdit()) return;
  const button = $('apply-import');
  button.disabled = true;
  const entries = preview.plan;
  const current = new Map(state.materials.map(item => [item.id, item]));
  for (const { item, existing } of entries) {
    const id = existing?.id ?? newId();
    current.set(id, { ...item, id });
  }
  const moved = entries.filter(({ item, existing }) => existing && item.location !== existing.location);
  const changes = moved.slice(0, 100).map(({ item, existing }) => ({
    type: '위치 이동', text: item.name, detail: locationPath(existing.location) + ' → ' + locationPath(item.location), date: new Date().toISOString()
  }));
  const history = newHistory('엑셀 등록', $('filename').textContent, '재료 ' + entries.length + '건 저장' + (moved.length ? ' · 위치 이동 ' + moved.length + '건' : ''));
  history.splice(1, 0, ...changes);
  try {
    await save({ materials: [...current.values()], history: history.slice(0, 250) });
    $('import-dialog').close();
    clearSearch();
    changeLocation(entries[0].item.location);
    toast(entries.length + '건을 저장했습니다.');
  } catch (cause) {
    $('import-error').textContent = cause.message;
    try { await showImport(Number($('sheet-select').value), fileChange); }
    catch { button.disabled = true; }
  }
});

function clearSearch() {
  query = '';
  $('search-input').value = '';
  $('clear-search').hidden = true;
  renderSearch();
}

$('search-form').addEventListener('submit', event => {
  event.preventDefault();
  query = $('search-input').value.trim();
  renderSearch();
});
$('search-input').addEventListener('input', event => {
  $('clear-search').hidden = !event.target.value;
  if (!event.target.value) clearSearch();
});
$('clear-search').addEventListener('click', () => { clearSearch(); $('search-input').focus(); });
$('scene').addEventListener('keydown', event => {
  const direction = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
  if (!direction) return;
  event.preventDefault();
  const drawers = rooms.find(room => room.id === roomId).groups.flat();
  const current = drawers.findIndex(drawer => drawer.id === locationId);
  changeLocation(drawers[(current + direction + drawers.length) % drawers.length].id);
});
$('add-item').addEventListener('click', () => openItem());
$('remove-item').addEventListener('click', () => removeItems(editing?.id));
$('clear-samples').addEventListener('click', () => removeItems());
$('open-import').addEventListener('click', () => { resetImport(); $('import-dialog').showModal(); });
$('download-template').addEventListener('click', () => {
  download([headerNames, ['예시 재료','규격 예시',1,'개','P-A1','이 행을 지운 후 작성하세요.','']], '재료등록_양식.xlsx');
});
document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const { room, camera, location, edit, close } = button.dataset;
  if (button.dataset.program) selectProgram(button.dataset.program);
  if (room) selectRoom(room);
  if (camera) scene.camera(camera);
  if (location) {
    clearSearch();
    changeLocation(location);
    $('drawer-detail').scrollIntoView({ block: 'nearest' });
  }
  if (edit) openItem(edit);
  if (close) $(close).close();
  if ('clear' in button.dataset) clearSearch();
  if ('addHere' in button.dataset) openItem(undefined, locationId);
  if ('export' in button.dataset) download([headerNames, ...state.materials.map(item =>
    [item.name, item.spec, item.qty, item.unit, item.location, item.note, item.id])], '실습재료_목록.xlsx');
});
$('import-codes').innerHTML = '<dl>' + rooms.map(room => '<div><dt>' + room.prefix + ' ' + room.name + '</dt><dd>' +
  room.groups.flat().map(drawer => drawer.id).join(' · ') + '</dd></div>').join('') + '</dl>';
render();
loadState();
