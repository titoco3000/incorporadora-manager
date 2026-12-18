// The Lambda runs in UTC; "today" for the users is the date in Brazil.
const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' });

// 'YYYY-MM-DD'
export const localDate = (date = new Date()): string => formatter.format(date);
