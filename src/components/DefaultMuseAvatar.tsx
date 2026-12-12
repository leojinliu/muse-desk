import React from 'react';
import { EDITORIAL_SWATCHES } from '../theme/tokens';
import type { AccentColorKey } from '../types';

interface DefaultMuseAvatarProps {
  color: AccentColorKey;
  size?: number;
  className?: string;
}

export const DefaultMuseAvatar: React.FC<DefaultMuseAvatarProps> = ({
  color,
  size = 38,
  className = '',
}) => {
  const swatch = EDITORIAL_SWATCHES[color] ?? EDITORIAL_SWATCHES.sage;

  return (
    <div
      style={{ width: size, height: size, backgroundColor: swatch.backdrop }}
      className={`rounded-[10px] flex items-center justify-center overflow-hidden shrink-0 ${className}`}
    >
      {/* Bespoke flat-toned Muse companion silhouette (no gradients) */}
      <svg
        viewBox="0 0 40 40"
        fill="none"
        className="w-[74%] h-[74%]"
        aria-hidden="true"
      >
        {/* Soft Muse crown / companion ears */}
        <path
          d="M11 16C11 10.8 14.9 7 20 7C25.1 7 29 10.8 29 16V20.5C29 24.4 25.8 27.5 21.8 27.5H18.2C14.2 27.5 11 24.4 11 20.5V16Z"
          fill="#FFFFFF"
          fillOpacity="0.95"
        />
        <circle cx="11" cy="17.5" r="2.7" fill="#FFFFFF" fillOpacity="0.72" />
        <circle cx="29" cy="17.5" r="2.7" fill="#FFFFFF" fillOpacity="0.72" />
        {/* Warm shoulders */}
        <path
          d="M10.5 34.5C11.4 30.1 15.1 28 20 28C24.9 28 28.6 30.1 29.5 34.5"
          stroke="#FFFFFF"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        {/* Expressive eyes */}
        <circle cx="16.6" cy="17.8" r="1.45" fill={swatch.backdrop} />
        <circle cx="23.4" cy="17.8" r="1.45" fill={swatch.backdrop} />
        {/* Subtle smile */}
        <path
          d="M17.8 21.6C18.5 22.4 19.3 22.7 20 22.7C20.7 22.7 21.5 22.4 22.2 21.6"
          stroke={swatch.backdrop}
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
};
