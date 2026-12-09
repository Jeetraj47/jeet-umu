import { LightingMode, Season } from '../data/campusData';

export interface RanchiEnvironment {
  lightingMode: LightingMode;
  season: Season;
  istHour: number;
  istMinute: number;
  istMonth: number; // 1..12
  istDay: number;   // 1..31
  istTimeLabel: string;
  periodLabel: string;
  seasonLabel: string;
}

const IST_PARTS_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/**
 * Determines Ranchi, Jharkhand (Chota Nagpur Plateau) regional season from IST month & day:
 * - Spring (Basant): Feb 15 – Mar 31
 * - Summer: Apr 1 – Jun 14
 * - Monsoon (Southwest Monsoon): Jun 15 – Oct 10
 * - Winter (Plateau Cool Season): Oct 11 – Feb 14
 */
export function getRanchiSeason(month: number, day: number): Season {
  const md = month * 100 + day;
  if (md >= 215 && md <= 331) return 'spring';
  if (md >= 401 && md <= 614) return 'summer';
  if (md >= 615 && md <= 1010) return 'monsoon';
  return 'winter';
}

/**
 * Determines campus sky/lighting phase for Ranchi, Jharkhand (IST, Asia/Kolkata):
 * - Dawn (Golden): 05:30 – 06:44
 * - Day: 06:45 – 17:14
 * - Dusk (Golden): 17:15 – 18:44
 * - Night: 18:45 – 05:29
 */
export function getIndianTimeLighting(hour: number, minute: number): {
  lightingMode: LightingMode;
  periodLabel: string;
} {
  const mins = hour * 60 + minute;
  if (mins >= 5 * 60 + 30 && mins < 6 * 60 + 45) {
    return { lightingMode: 'golden', periodLabel: 'Dawn' };
  }
  if (mins >= 6 * 60 + 45 && mins < 17 * 60 + 15) {
    return { lightingMode: 'day', periodLabel: 'Day' };
  }
  if (mins >= 17 * 60 + 15 && mins < 18 * 60 + 45) {
    return { lightingMode: 'golden', periodLabel: 'Dusk' };
  }
  return { lightingMode: 'night', periodLabel: 'Night' };
}

const SEASON_LABELS: Record<Season, string> = {
  spring: 'Spring',
  summer: 'Summer',
  monsoon: 'Monsoon',
  winter: 'Winter',
};

/**
 * Computes real-time Indian Standard Time (Asia/Kolkata) lighting and
 * Ranchi, Jharkhand regional season for any Date (defaults to current time).
 */
export function getRanchiEnvironment(now: Date = new Date()): RanchiEnvironment {
  const parts = IST_PARTS_FORMATTER.formatToParts(now);
  const lookup = (type: Intl.DateTimeFormatPartTypes): number => {
    const raw = parts.find((p) => p.type === type)?.value ?? '0';
    return Number.parseInt(raw, 10);
  };

  const istMonth = lookup('month');
  const istDay = lookup('day');
  const rawHour = lookup('hour');
  const istHour = rawHour === 24 ? 0 : rawHour;
  const istMinute = lookup('minute');

  const { lightingMode, periodLabel } = getIndianTimeLighting(istHour, istMinute);
  const season = getRanchiSeason(istMonth, istDay);

  const hh = String(istHour).padStart(2, '0');
  const mm = String(istMinute).padStart(2, '0');

  return {
    lightingMode,
    season,
    istHour,
    istMinute,
    istMonth,
    istDay,
    istTimeLabel: `${hh}:${mm} IST`,
    periodLabel,
    seasonLabel: SEASON_LABELS[season],
  };
}
