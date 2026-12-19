export const CONFIG = {
  hostName: process.env.HOST_NAME ?? "Maynard",
  eventTitle: process.env.EVENT_TITLE ?? "30-minute intro call",
  timezone: process.env.HOST_TIMEZONE ?? "Asia/Manila",
  slotMinutes: 30,
  startHour: 9, // host-local, inclusive
  endHour: 17, // host-local, last slot must end by this hour
  workDays: [1, 2, 3, 4, 5], // 0 = Sunday
  daysAhead: 21,
  minNoticeHours: 2,
};
