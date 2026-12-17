function getLocalDateISO(date = new Date()) {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addDaysISO(dateISO, days) {
  const [y, m, d] = String(dateISO).split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return getLocalDateISO(dt);
}

function enumerateDateRange(startDateISO, endDateISO) {
  const dates = [];
  const [sy, sm, sd] = String(startDateISO).split('-').map(Number);
  const [ey, em, ed] = String(endDateISO).split('-').map(Number);
  const cursor = new Date(sy, sm - 1, sd);
  const end = new Date(ey, em - 1, ed);
  let safety = 0;
  while (cursor <= end && safety < 366) {
    dates.push(getLocalDateISO(cursor));
    cursor.setDate(cursor.getDate() + 1);
    safety += 1;
  }
  return dates;
}

function makeReferenceNumber(prefix = 'REF') {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  const ms = String(now.getTime()).slice(-4);
  return `${prefix}-${y}${m}${d}-${ms}${rand}`;
}

module.exports = {
  getLocalDateISO,
  addDaysISO,
  enumerateDateRange,
  makeReferenceNumber,
};
