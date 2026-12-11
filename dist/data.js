const roomNames = [
  ['prep', '준비보관실', 'P'], ['analysis', '종합분석기기실습실', 'A'],
  ['bio', '바이오실습실', 'B'], ['medicine', '미생물의약품실습실', 'M'],
  ['process', '바이오공정실습실', 'S']
];

export const rooms = roomNames.map(([id, name, prefix], variant) => {
  const groups = ['A', 'B', 'C'].map(letter => Array.from({ length: letter === 'C' ? 2 : 3 }, (_, index) => {
    const short = letter + (index + 1);
    return { id: prefix + '-' + short, short, room: id, name: letter + ' 보관장 ' + (index + 1) + '번 서랍' };
  }));
  return { id, name, prefix, groups, variant };
});

export const mapLocations = rooms.flatMap(room => room.groups.flat());

export const programs = [
  { id: 'pharma', name: '바이오제약전공', roomIds: [...rooms.map(room => room.id), 'other'] },
  { id: 'chemical', name: '생명화공전공', roomIds: ['analysis', 'bio', 'medicine', 'process'] }
];

export const headerNames = ['재료명','규격','수량','단위','보관위치','메모','재료 ID'];
const aliases = [
  ['재료명','품목명','품명','물품명','물품','재료','품목','name','material'],
  ['규격','크기','사양','spec','specification','size'],
  ['수량','재고','재고수량','개수','qty','quantity'],
  ['단위','unit'],
  ['보관위치','위치코드','서랍코드','보관장소','보관실','보관함','위치','장소','location','storage'],
  ['메모','비고','참고','note','memo'],
  ['재료id','품목id','itemid','id']
];

export function initialState() {
  const rows = [
    ['피펫 팁','200 µL',12,'박스','P-A1','파란색 라벨 상자'],
    ['니트릴 장갑','M',8,'박스','P-A1',''],
    ['라벨 스티커','흰색',5,'롤','P-A1',''],
    ['비커','250 mL',14,'개','P-A2',''],
    ['계량 스푼','소형',12,'개','P-A3',''],
    ['눈금 실린더','100 mL',8,'개','P-B1',''],
    ['깔때기','70 mm',6,'개','P-B2',''],
    ['시험관 랙','24구',7,'개','P-C1',''],
    ['피펫 팁','200 µL',4,'박스','B-A2','예비분'],
    ['보안경','표준형',16,'개','A-A1',''],
    ['튜브 랙','50구',3,'개','M-B2',''],
    ['라벨 테이프','파란색',2,'롤','S-C1',''],
    ['실습용 트레이','중형',5,'개','외부 보관실 선반 2','별도 보관 예시'],
    ['니트릴 장갑','S',6,'박스','P-A2',''],
    ['니트릴 장갑','L',7,'박스','P-A3',''],
    ['일회용 마스크','일반형',4,'박스','P-B1',''],
    ['일회용 앞치마','비닐',22,'장','P-B2',''],
    ['종이 타월','소형',9,'팩','P-B3',''],
    ['와이퍼','무먼지형',6,'팩','P-B3',''],
    ['파라필름','50 mm',3,'롤','P-C1',''],
    ['알루미늄 포일','30 cm',5,'롤','P-C2',''],
    ['유성 마커','검정',16,'개','P-C2',''],
    ['재고 라벨','방수형',2,'팩','P-A1',''],
    ['보관용 지퍼백','중형',7,'팩','P-C2',''],
    ['세척 브러시','시험관용',8,'개','P-B2',''],
    ['바이알','2 mL',8,'팩','A-A1',''],
    ['바이알 뚜껑','스크루형',5,'팩','A-A2',''],
    ['바이알 랙','50구',3,'개','A-A2',''],
    ['메스플라스크','50 mL',8,'개','A-A3',''],
    ['메스플라스크','100 mL',6,'개','A-A3',''],
    ['유리 비커','100 mL',14,'개','A-B1',''],
    ['스포이트','3 mL',4,'팩','A-B2',''],
    ['시료 주걱','스테인리스',6,'개','A-B2',''],
    ['석영 큐벳 보관함','4구',2,'개','A-B3',''],
    ['칭량 접시','소형',4,'팩','A-C1',''],
    ['흡수 패드','중형',3,'팩','A-C2',''],
    ['피펫 팁','10 µL',5,'박스','B-A1',''],
    ['피펫 팁','1,000 µL',6,'박스','B-A2',''],
    ['마이크로튜브','1.5 mL',10,'팩','B-A3',''],
    ['마이크로튜브','2 mL',7,'팩','B-A3',''],
    ['슬라이드 글라스','표준형',6,'박스','B-B1',''],
    ['커버 글라스','18×18 mm',4,'박스','B-B1',''],
    ['현미경 렌즈 페이퍼','소형',5,'팩','B-B2',''],
    ['스포이트','1 mL',6,'팩','B-B2',''],
    ['마이크로튜브 랙','80구',3,'개','B-B3',''],
    ['플라스틱 핀셋','일반형',12,'개','B-C1',''],
    ['시료 보관 상자','81구',4,'개','B-C2',''],
    ['타이머','디지털',3,'개','B-C2',''],
    ['빈 페트리 접시','90 mm',8,'팩','M-A1',''],
    ['시험관','10 mL',12,'개','M-A2',''],
    ['시험관 마개','고무',20,'개','M-A2',''],
    ['실습용 면봉','개별 포장',6,'팩','M-A3',''],
    ['일회용 스패튤러','소형',5,'팩','M-B1',''],
    ['보호 소매','비닐',18,'쌍','M-B2',''],
    ['폐기물 분류 라벨','접착형',3,'팩','M-B3',''],
    ['세척용 비커','500 mL',8,'개','M-C1',''],
    ['작업대 매트','40×60 cm',5,'장','M-C2',''],
    ['보호 안면 가리개','밴드형',9,'개','M-C2',''],
    ['플라스틱 눈금 실린더','250 mL',7,'개','S-A1',''],
    ['플라스틱 눈금 실린더','500 mL',5,'개','S-A2',''],
    ['세척병','250 mL',8,'개','S-A2',''],
    ['튜브 정리 클립','소형',14,'개','S-A3',''],
    ['계량컵','500 mL',6,'개','S-B1',''],
    ['시료 운반통','손잡이형',4,'개','S-B2',''],
    ['받침 트레이','대형',5,'개','S-B3',''],
    ['눈금 스티커','방수형',3,'롤','S-C1',''],
    ['실리콘 매트','내열형',4,'장','S-C2',''],
    ['플라스틱 깔때기','대형',6,'개','S-C2',''],
    ['여분 보관 상자','대형',4,'개','외부 보관실 선반 2',''],
    ['시료 운반 바구니','중형',3,'개','공용 보관실 선반 1','']
  ];
  return {
    materials: rows.map(([name, spec, qty, unit, location, note], index) =>
      ({ id: 'example-' + (index + 1), name, spec, qty, unit, location, note, sample: true })),
    history: [],
    exampleRevision: 2
  };
}

export function withUpdatedExamples(state) {
  if (state.exampleRevision === 2) return state;
  const materials = [...state.materials];
  if (materials.some(item => item.sample)) {
    const ids = new Set(materials.map(item => item.id));
    const keys = new Set(materials.map(materialKey));
    for (const item of initialState().materials.slice(13)) {
      if (materials.length >= 5000) break;
      const signature = materialKey(item);
      if (ids.has(item.id) || keys.has(signature)) continue;
      materials.push(item);
      keys.add(signature);
    }
  }
  return { ...state, materials, exampleRevision: 2 };
}

export function findLocation(raw) {
  const value = String(raw).trim();
  return mapLocations.find(location => location.id.toLowerCase() === value.toLowerCase() ||
    (rooms.find(room => room.id === location.room).name + ' ' + location.name).toLowerCase() === value.toLowerCase());
}

export function locationPath(location) {
  const point = findLocation(location);
  return point ? rooms.find(room => room.id === point.room).name + ' › ' + point.name : '별도 보관 › ' + location;
}

const clean = value => String(value ?? '').trim();
const key = value => clean(value).toLocaleLowerCase();
export const materialKey = material => JSON.stringify([material.name, material.spec, material.location].map(key));
const normalizeHeader = value => key(value).replace(/[\s_-]/g, '');

export function planImport(rows, materials) {
  const headers = rows.slice(0, 25).findIndex(row => {
    const keys = row.map(normalizeHeader);
    return [0, 2, 4].every(field => keys.some(value => aliases[field].includes(value)));
  });
  if (headers < 0) throw new Error('필수 열인 재료명, 수량, 보관위치를 찾을 수 없습니다. 다운로드한 양식의 열 이름을 확인하세요.');
  const columns = aliases.map(names => rows[headers].findIndex(value => names.includes(normalizeHeader(value))));
  const known = new Map(materials.map(material => [materialKey(material), material]));
  const byId = new Map(materials.map(material => [material.id, material]));
  const plan = [], errors = [];
  const used = new Set(), usedIds = new Set();

  for (let i = headers + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row.some(value => clean(value))) continue;
    if (plan.length + errors.length >= 3000) throw new Error('한 시트에서 최대 3,000행까지 가져올 수 있습니다.');
    const [name, spec, quantity, unit, rawLocation, note, id] = columns.map(column => clean(row[column]));
    const location = findLocation(rawLocation)?.id ?? rawLocation;
    const qty = Number(quantity.replace(/,/g, ''));
    const line = row.line ?? i + 1;
    const item = { name, spec, qty, unit, location, note };
    const signature = materialKey(item);
    const naturalMatch = known.get(signature);
    const idMatch = byId.get(id);
    const existing = idMatch ?? naturalMatch;
    let issue;
    if (!name || !location || !quantity || location === '__new') issue = '재료명, 수량, 보관위치를 입력하세요.';
    else if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(quantity) || !Number.isFinite(qty) || qty > 999999999) issue = '수량은 0 이상의 숫자로 입력하세요.';
    else if (name.length > 120 || spec.length > 100 || unit.length > 30 || location.length > 100 || note.length > 400) issue = '텍스트 길이가 허용 범위를 초과했습니다.';
    else if (naturalMatch && idMatch && naturalMatch.id !== idMatch.id) issue = '이 보관 위치에 동일한 재료명과 규격이 있습니다.';
    else if (used.has(signature) || (existing && usedIds.has(existing.id))) issue = '시트에 중복 등록된 재료입니다.';
    if (issue) { errors.push({ line, issue }); continue; }
    used.add(signature);
    if (existing) usedIds.add(existing.id);
    plan.push({ line, existing, item });
  }
  return { plan, errors };
}
