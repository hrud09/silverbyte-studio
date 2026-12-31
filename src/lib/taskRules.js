/** Task wording and small rules shared by the server and the browser. No database access here. */

export const TASK_STATUS = {
  OFFERED: { studio: 'Waiting for an answer', artist: 'New offer', group: 'artist' },
  WORKING: { studio: 'In progress', artist: 'To do', group: 'artist' },
  CHANGES: { studio: 'Changes requested', artist: 'Changes needed', group: 'finish' },
  SUBMITTED: { studio: 'Submitted', artist: 'In review', group: 'review' },
  IMPORTING: { studio: 'Mac is cutting it', artist: 'In review', group: 'finish' },
  CUT: { studio: 'Cut and ready to check', artist: 'In review', group: 'review' },
  ACCEPTED: { studio: 'Accepted', artist: 'Accepted', group: 'done' },
  DECLINED: { studio: 'Declined', artist: 'Declined', group: '' },
  CANCELLED: { studio: 'Cancelled', artist: 'Cancelled', group: '' },
};
export const OPEN = ['OFFERED', 'WORKING', 'CHANGES', 'SUBMITTED', 'IMPORTING', 'CUT'];
export const ARTIST_WORKING = ['WORKING', 'CHANGES'];

export const money = (n) => `BDT ${Number(n || 0).toLocaleString('en-US')}`;

/** Deadlines are whole days in Bangladesh, where the studio is. */
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
export const isDay = (value) =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
export const daysUntil = (day) => Math.round((Date.parse(day) - Date.parse(today())) / 864e5);
export const showDay = (day) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export function dueText(task) {
  if (!task.due) return 'No deadline';
  if (!['OFFERED', ...ARTIST_WORKING].includes(task.status)) return `Due ${showDay(task.due)}`;
  const days = daysUntil(task.due);
  if (days < 0) return `${-days} ${days === -1 ? 'day' : 'days'} late`;
  if (days === 0) return 'Due today';
  if (days === 1) return 'Due tomorrow';
  return `Due ${showDay(task.due)}`;
}
export const isLate = (task) => Boolean(task.due) && ARTIST_WORKING.includes(task.status) && daysUntil(task.due) < 0;

/** What a sheet shows once an online task is taken into account. */
export function overlay(sheet, task) {
  const group = sheet.macGroup;
  const detail = sheet.macDetail;
  if (!task || !OPEN.includes(task.status) || group === 'done') return { group, detail };
  const who = task.artist.name;
  switch (task.status) {
    case 'OFFERED': return { group: 'artist', detail: `Offered to ${who}` };
    case 'WORKING': return { group: 'artist', detail: `With ${who}` };
    case 'CHANGES': return { group: 'artist', detail: `Changes asked from ${who}` };
    case 'SUBMITTED': return { group: 'review', detail: `Submitted by ${who}` };
    case 'IMPORTING': return { group: 'finish', detail: 'Your Mac is cutting it' };
    default: return group === 'make' ? { group: 'finish', detail: 'Waiting for your Mac' } : { group, detail };
  }
}
