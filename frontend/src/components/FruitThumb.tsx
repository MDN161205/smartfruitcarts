'use client';

import {useState} from 'react';
import type {FruitKey} from '@/lib/types';

const FRUIT_PHOTOS: Partial<Record<FruitKey, string>> = {
  banana: '/images/fruit_banana_1798624340758.jpg',
  mango: '/images/fruit_mango_1798624342151.jpg',
  apple: '/images/fruit_apple_1798624342015.jpg',
  pomegranate: '/images/fruit_pomegranate_1798624342459.jpg',
};

function OrangeSvg() {
  return (
    <svg viewBox="0 0 80 80" className="w-full h-full" aria-hidden="true">
      <rect width="80" height="80" fill="#FFF7ED" />
      <ellipse cx="40" cy="64" rx="22" ry="5" fill="#FED7AA" opacity="0.7" />
      <circle cx="40" cy="42" r="22" fill="#F97316" />
      <circle cx="34" cy="34" r="14" fill="#FB923C" opacity="0.55" />
      <ellipse cx="32" cy="30" rx="5" ry="3" transform="rotate(-28 32 30)" fill="#FFEDD5" opacity="0.7" />
      <circle cx="48" cy="48" r="1.2" fill="#C2410C" opacity="0.35" />
      <circle cx="42" cy="54" r="1.1" fill="#C2410C" opacity="0.3" />
      <circle cx="52" cy="39" r="1.1" fill="#C2410C" opacity="0.3" />
      <path d="M40 21 C40 16 42 13 44 12" stroke="#78350F" strokeWidth="2.8" strokeLinecap="round" fill="none" />
      <path d="M41 19 C49 12 58 14 59 18 C52 24 44 23 41 19 Z" fill="#16A34A" />
      <path d="M42 19 C48 18 53 18 57 18" stroke="#15803D" strokeWidth="1" strokeLinecap="round" fill="none" />
    </svg>
  );
}

function GrapesSvg() {
  return (
    <svg viewBox="0 0 80 80" className="w-full h-full" aria-hidden="true">
      <rect width="80" height="80" fill="#F0FDF4" />
      <ellipse cx="40" cy="66" rx="18" ry="4.5" fill="#BBF7D0" opacity="0.8" />
      <path d="M40 13 C40 19 40 23 40 25" stroke="#78350F" strokeWidth="2.8" strokeLinecap="round" fill="none" />
      <path d="M40 19 C32 13 24 15 23 20 C29 25 36 24 40 19 Z" fill="#15803D" />
      <path d="M41 18 C48 12 55 15 56 19 C50 23 44 22 41 18 Z" fill="#16A34A" />
      <g>
        <circle cx="31" cy="32" r="8" fill="#65A30D" />
        <circle cx="40" cy="30" r="8" fill="#84CC16" />
        <circle cx="49" cy="32" r="8" fill="#65A30D" />
        <circle cx="28" cy="43" r="8" fill="#84CC16" />
        <circle cx="37" cy="42" r="8.2" fill="#A3E635" />
        <circle cx="46" cy="42" r="8" fill="#84CC16" />
        <circle cx="53" cy="43" r="7.5" fill="#65A30D" />
        <circle cx="34" cy="52" r="7.8" fill="#65A30D" />
        <circle cx="44" cy="52" r="7.8" fill="#84CC16" />
        <circle cx="39" cy="60" r="7.2" fill="#65A30D" />
      </g>
      <g fill="#ECFCCB" opacity="0.65">
        <circle cx="29" cy="29" r="2" />
        <circle cx="38" cy="27" r="2" />
        <circle cx="35" cy="39" r="2.2" />
        <circle cx="44" cy="39" r="2" />
        <circle cx="42" cy="49" r="1.8" />
      </g>
    </svg>
  );
}

function FallbackFruitSvg({fruitKey}: {fruitKey: FruitKey}) {
  const palette: Record<FruitKey, {bg: string; dot: string}> = {
    banana: {bg: '#FEF9C3', dot: '#EAB308'},
    mango: {bg: '#FEF3C7', dot: '#F59E0B'},
    apple: {bg: '#FEE2E2', dot: '#DC2626'},
    orange: {bg: '#FFEDD5', dot: '#EA580C'},
    pomegranate: {bg: '#FFE4E6', dot: '#E11D48'},
    grapes: {bg: '#DCFCE7', dot: '#16A34A'},
  };
  const colors = palette[fruitKey];
  return (
    <div
      className="w-full h-full flex items-center justify-center"
      style={{backgroundColor: colors.bg}}
      aria-hidden="true"
    >
      <svg viewBox="0 0 40 40" className="w-2/3 h-2/3">
        <circle cx="20" cy="22" r="12" fill={colors.dot} />
        <path d="M20 10 C22 5 28 5 30 8 C26 11 22 11 20 10 Z" fill="#15803D" />
      </svg>
    </div>
  );
}

export function FruitThumb({
  fruitKey,
  alt,
  className = '',
}: {
  fruitKey: FruitKey;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const src = FRUIT_PHOTOS[fruitKey];

  if (fruitKey === 'orange') {
    return (
      <div className={`overflow-hidden ${className}`}>
        <OrangeSvg />
      </div>
    );
  }
  if (fruitKey === 'grapes') {
    return (
      <div className={`overflow-hidden ${className}`}>
        <GrapesSvg />
      </div>
    );
  }
  if (!src || failed) {
    return (
      <div className={`overflow-hidden ${className}`}>
        <FallbackFruitSvg fruitKey={fruitKey} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className={`object-cover bg-surface-ground ${className}`}
    />
  );
}
