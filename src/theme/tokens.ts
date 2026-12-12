import type { AccentColorKey } from '../types';

export const WARM_FOLIO_TOKENS = {
  light: {
    canvas: '#F2F4F7',
    page: '#FFFFFF',
    well: '#EEF1F5',
    hairline: '#E1E6ED',
    ink: '#14181F',
    secondary: '#55606E',
    tertiary: '#8A94A3',
    accent: '#1B8BD4',
    accentHover: '#1577B8',
    accentSoft: '#DCEFFA',
    barMuted: '#A9CCE4',
    chip: '#EDF2F7',
    flag: '#E5484D',
  },
  dark: {
    canvas: '#0A0C10',
    page: '#14171D',
    well: '#1C2027',
    hairline: '#262B34',
    ink: '#F4F6F9',
    secondary: '#B8C0CC',
    tertiary: '#7E8794',
    accent: '#3FA9E0',
    accentHover: '#5BB8E8',
    accentSoft: '#17384A',
    barMuted: '#3D5A6E',
    chip: '#1E242E',
    flag: '#F06A6E',
  },
} as const;

export interface EditorialSwatch {
  key: AccentColorKey;
  label: string;
  hex: string;
  backdrop: string;
  softBg: string;
}

// Flat editorial ink & backdrop tones from Warm Folio (zero decorative gradients)
export const EDITORIAL_SWATCHES: Record<AccentColorKey, EditorialSwatch> = {
  sage: {
    key: 'sage',
    label: '青苔绿',
    hex: '#2F5D46',
    backdrop: '#537165',
    softBg: 'rgba(47, 93, 70, 0.14)',
  },
  iris: {
    key: 'iris',
    label: '深海青',
    hex: '#3A4FA0',
    backdrop: '#27407E',
    softBg: 'rgba(58, 79, 160, 0.14)',
  },
  amber: {
    key: 'amber',
    label: '赭石棕',
    hex: '#3FA9E0',
    backdrop: '#DC7C29',
    softBg: 'rgba(200, 100, 30, 0.14)',
  },
  rose: {
    key: 'rose',
    label: '胭脂红',
    hex: '#A8424A',
    backdrop: '#8E3E44',
    softBg: 'rgba(168, 66, 74, 0.14)',
  },
  sky: {
    key: 'sky',
    label: '霁青蓝',
    hex: '#386C82',
    backdrop: '#4C7C90',
    softBg: 'rgba(56, 108, 130, 0.14)',
  },
  plum: {
    key: 'plum',
    label: '暮桑紫',
    hex: '#6B4E71',
    backdrop: '#624868',
    softBg: 'rgba(107, 78, 113, 0.14)',
  },
  coral: {
    key: 'coral',
    label: '赤陶橘',
    hex: '#B85A42',
    backdrop: '#A6523C',
    softBg: 'rgba(184, 90, 66, 0.14)',
  },
  slate: {
    key: 'slate',
    label: '松烟灰',
    hex: '#5B656E',
    backdrop: '#555E66',
    softBg: 'rgba(91, 101, 110, 0.14)',
  },
};

export const SWATCH_LIST = Object.values(EDITORIAL_SWATCHES);
