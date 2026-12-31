const format = (options) => {
  const f = new Intl.DateTimeFormat('vi-VN', options);
  return (date) => f.format(new Date(date));
};

export const formatTime = format({ hour: '2-digit', minute: '2-digit' });
export const formatPercent = (p, digits = 1) =>
  `${(p * 100).toLocaleString('vi-VN', { minimumFractionDigits: digits, maximumFractionDigits: digits })}%`;
export const formatNumber = (n, digits = 2) =>
  n.toLocaleString('vi-VN', { minimumFractionDigits: digits, maximumFractionDigits: digits });

export const formatDay = format({ weekday: 'long', day: 'numeric', month: 'numeric' });
export const formatDate = format({ day: '2-digit', month: '2-digit', year: 'numeric' });
export const formatDayMonth = format({ day: 'numeric', month: 'numeric' });

const SPECIAL_STATUS = { POSTPONED: 'Hoãn', CANCELLED: 'Hủy', SUSPENDED: 'Tạm dừng', PAUSED: 'Nghỉ giữa hiệp' };

export const statusLabel = (match) => {
  if (match.status === 'FINISHED') return 'Hết giờ';
  if (SPECIAL_STATUS[match.source_status]) return SPECIAL_STATUS[match.source_status];
  if (match.status === 'LIVE') return match.live_minute == null ? 'Đang đá' : `Phút ${match.live_minute}`;
  return match.kickoff_at ? formatTime(match.kickoff_at) : 'Chưa có giờ';
};

export const countdown = (kickoffAt, now) => {
  const minutes = Math.ceil((new Date(kickoffAt) - now) / 60_000);
  if (minutes <= 0) return null;
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  if (days > 0) return `Còn ${days} ngày ${hours} giờ`;
  return hours > 0 ? `Còn ${hours} giờ ${minutes % 60} phút` : `Còn ${minutes} phút`;
};
