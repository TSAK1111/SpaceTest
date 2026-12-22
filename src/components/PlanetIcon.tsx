import React, { useId } from 'react';

interface PlanetIconProps {
  id: string;
  size?: number;
  className?: string;
}

/**
 * High-craft shaded SVG celestial miniatures with directional sunlight,
 * terminator shadow, atmospheric Fresnel glow, and true front/back ring occlusion.
 * Uses useId() so duplicate miniatures across HUD panels never collide on <defs> IDs.
 */
export const PlanetIcon: React.FC<PlanetIconProps> = ({ id, size = 20, className = '' }) => {
  const rawUid = useId();
  const uid = rawUid.replace(/[^a-zA-Z0-9_-]/g, '');
  const u = (name: string) => `pi-${id}-${name}-${uid}`;

  switch (id) {
    case 'sun':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={u('corona')} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fff6d1" stopOpacity="0.95" />
              <stop offset="38%" stopColor="#ffb648" stopOpacity="0.72" />
              <stop offset="68%" stopColor="#f97316" stopOpacity="0.26" />
              <stop offset="100%" stopColor="#ea580c" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={u('core')} cx="38%" cy="34%" r="65%">
              <stop offset="0%" stopColor="#fffef0" />
              <stop offset="35%" stopColor="#ffe17d" />
              <stop offset="72%" stopColor="#ff9a2e" />
              <stop offset="100%" stopColor="#c2410c" />
            </radialGradient>
            <clipPath id={u('clip')}>
              <circle cx="16" cy="16" r="9.4" />
            </clipPath>
          </defs>
          <circle cx="16" cy="16" r="15.5" fill={`url(#${u('corona')})`} />
          <g clipPath={`url(#${u('clip')})`}>
            <circle cx="16" cy="16" r="9.4" fill={`url(#${u('core')})`} />
            <ellipse cx="12.5" cy="13" rx="3.4" ry="2" fill="#fff7d6" opacity="0.38" />
            <ellipse cx="19.5" cy="18.2" rx="3.8" ry="1.6" fill="#ea580c" opacity="0.25" />
            <circle cx="14.2" cy="19.5" r="2.2" fill="#f59e0b" opacity="0.28" />
            <circle cx="19" cy="12" r="1.8" fill="#fef08a" opacity="0.32" />
          </g>
        </svg>
      );

    case 'mercury':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={u('base')} cx="34%" cy="30%" r="72%">
              <stop offset="0%" stopColor="#d6d3ce" />
              <stop offset="48%" stopColor="#9d9992" />
              <stop offset="82%" stopColor="#5b5752" />
              <stop offset="100%" stopColor="#262320" />
            </radialGradient>
            <radialGradient id={u('shade')} cx="75%" cy="75%" r="65%">
              <stop offset="0%" stopColor="#080706" stopOpacity="0.62" />
              <stop offset="100%" stopColor="#080706" stopOpacity="0" />
            </radialGradient>
            <clipPath id={u('clip')}>
              <circle cx="16" cy="16" r="10.2" />
            </clipPath>
          </defs>
          <g clipPath={`url(#${u('clip')})`}>
            <circle cx="16" cy="16" r="10.2" fill={`url(#${u('base')})`} />
            <circle cx="12" cy="12.5" r="2.6" fill="#7c7771" opacity="0.65" />
            <circle cx="11.6" cy="12.1" r="2.2" stroke="#dedbd6" strokeWidth="0.4" opacity="0.45" />
            <circle cx="18.2" cy="17.8" r="3.1" fill="#6b6761" opacity="0.58" />
            <circle cx="19" cy="10.6" r="1.4" fill="#827d77" opacity="0.55" />
            <circle cx="13.4" cy="20.4" r="1.8" fill="#5e5a54" opacity="0.6" />
            <circle cx="15.8" cy="14.2" r="1.1" fill="#e7e5e4" opacity="0.42" />
            <circle cx="16" cy="16" r="10.2" fill={`url(#${u('shade')})`} />
          </g>
        </svg>
      );

    case 'venus':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={u('halo')} cx="50%" cy="50%" r="50%">
              <stop offset="68%" stopColor="#f3d59b" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#e5b869" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={u('base')} cx="34%" cy="28%" r="76%">
              <stop offset="0%" stopColor="#fff3d1" />
              <stop offset="44%" stopColor="#e6bd7c" />
              <stop offset="78%" stopColor="#b98344" />
              <stop offset="100%" stopColor="#4f3318" />
            </radialGradient>
            <radialGradient id={u('shade')} cx="78%" cy="76%" r="64%">
              <stop offset="0%" stopColor="#1b0f05" stopOpacity="0.58" />
              <stop offset="100%" stopColor="#1b0f05" stopOpacity="0" />
            </radialGradient>
            <clipPath id={u('clip')}>
              <circle cx="16" cy="16" r="10.4" />
            </clipPath>
          </defs>
          <circle cx="16" cy="16" r="12.8" fill={`url(#${u('halo')})`} />
          <g clipPath={`url(#${u('clip')})`}>
            <circle cx="16" cy="16" r="10.4" fill={`url(#${u('base')})`} />
            <path d="M5 11.8c4.2-1.8 8.8.9 13.4-.3 3.1-.8 5.8-.1 8.6.9" stroke="#fff6db" strokeWidth="1.9" strokeLinecap="round" opacity="0.45" />
            <path d="M4.6 15.6c4.6-1.4 9.5 1.7 14.5.2 3-.9 5.5-.3 8.4.7" stroke="#c89250" strokeWidth="2.1" strokeLinecap="round" opacity="0.46" />
            <path d="M5.4 19.6c4.2-1.6 8.8 1 13.6-.2 2.8-.7 5.2-.1 7.6.8" stroke="#f7dfa8" strokeWidth="1.4" strokeLinecap="round" opacity="0.38" />
            <path d="M6.8 8.6c3.8-.9 8.2.4 12.6-.7" stroke="#d9aa68" strokeWidth="1.3" strokeLinecap="round" opacity="0.35" />
            <circle cx="16" cy="16" r="10.4" fill={`url(#${u('shade')})`} />
          </g>
        </svg>
      );

    case 'earth':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={u('atmo')} cx="50%" cy="50%" r="50%">
              <stop offset="68%" stopColor="#60a5fa" stopOpacity="0.48" />
              <stop offset="86%" stopColor="#38bdf8" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={u('ocean')} cx="34%" cy="30%" r="74%">
              <stop offset="0%" stopColor="#3b9eff" />
              <stop offset="40%" stopColor="#1d64c8" />
              <stop offset="76%" stopColor="#0f2f74" />
              <stop offset="100%" stopColor="#06122c" />
            </radialGradient>
            <radialGradient id={u('shade')} cx="80%" cy="76%" r="65%">
              <stop offset="0%" stopColor="#020617" stopOpacity="0.68" />
              <stop offset="100%" stopColor="#020617" stopOpacity="0" />
            </radialGradient>
            <clipPath id={u('clip')}>
              <circle cx="16" cy="16" r="10.6" />
            </clipPath>
          </defs>
          <circle cx="16" cy="16" r="13.4" fill={`url(#${u('atmo')})`} />
          <g clipPath={`url(#${u('clip')})`}>
            <circle cx="16" cy="16" r="10.6" fill={`url(#${u('ocean')})`} />
            {/* Stylized continents */}
            <path d="M9.6 10.6c1.5-1.2 3.7-.7 4.6.4.8 1 .1 2.2-.9 2.6-1 .4-1.3 1.4-.6 2.1.6.7.2 1.6-.6 1.8-.9.2-1.8-.6-2.4-1.5-.8-1.3-1.4-4.3-.1-5.4z" fill="#4f9b5e" />
            <path d="M12.2 17.6c1-.3 2.1.4 2.4 1.6.3 1.3-.3 3.2-1.2 4-.8.6-1.4-.1-1.6-1.2-.2-1.2-.9-2.2-.6-3.2.2-.6.5-1 1-1.2z" fill="#3f874d" />
            <path d="M17.8 9.8c1.6-.9 4-.4 5.2.9 1.1 1.2 1 3.3-.2 4.1-1.1.8-2.5.4-3.1 1.5-.5.9-1.2 1.6-2 1.2-.9-.4-1.3-2-.7-3.1.5-.9-.2-1.7-.7-2.4-.5-.7-.1-1.4 1.5-2.2z" fill="#599a59" />
            <path d="M19.8 11.4c1.1-.4 2.4.1 2.7 1 .3.8-.5 1.7-1.6 1.8-1 .1-1.7-.5-1.8-1.2-.1-.7.1-1.3.7-1.6z" fill="#a89f69" opacity="0.58" />
            {/* Polar ice caps */}
            <ellipse cx="16" cy="6.2" rx="4.6" ry="1.8" fill="#f1f5f9" opacity="0.76" />
            <ellipse cx="16" cy="26.1" rx="4.8" ry="1.5" fill="#e2e8f0" opacity="0.62" />
            {/* Wispy clouds */}
            <path d="M7 13.4c2.8-.9 5.5.4 8.2-.2" stroke="#ffffff" strokeWidth="1.2" strokeLinecap="round" opacity="0.52" />
            <path d="M14.2 16.5c3-.8 5.6.5 8.8-.4" stroke="#ffffff" strokeWidth="1.1" strokeLinecap="round" opacity="0.46" />
            <path d="M9.4 20.6c2.6-.5 4.9.3 7.2-.2" stroke="#ffffff" strokeWidth="0.95" strokeLinecap="round" opacity="0.34" />
            {/* Terminator shadow & soft limb rim */}
            <circle cx="16" cy="16" r="10.6" fill={`url(#${u('shade')})`} />
            <circle cx="16" cy="16" r="10.2" stroke="#bae6fd" strokeWidth="0.65" opacity="0.5" />
          </g>
        </svg>
      );

    case 'mars':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={u('halo')} cx="50%" cy="50%" r="50%">
              <stop offset="70%" stopColor="#f97316" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#ea580c" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={u('base')} cx="34%" cy="29%" r="74%">
              <stop offset="0%" stopColor="#f3a27a" />
              <stop offset="40%" stopColor="#d4633a" />
              <stop offset="78%" stopColor="#8d3219" />
              <stop offset="100%" stopColor="#3b1208" />
            </radialGradient>
            <radialGradient id={u('shade')} cx="78%" cy="76%" r="64%">
              <stop offset="0%" stopColor="#140402" stopOpacity="0.62" />
              <stop offset="100%" stopColor="#140402" stopOpacity="0" />
            </radialGradient>
            <clipPath id={u('clip')}>
              <circle cx="16" cy="16" r="10" />
            </clipPath>
          </defs>
          <circle cx="16" cy="16" r="12.4" fill={`url(#${u('halo')})`} />
          <g clipPath={`url(#${u('clip')})`}>
            <circle cx="16" cy="16" r="10" fill={`url(#${u('base')})`} />
            {/* Dark basaltic regions */}
            <path d="M9.6 15.8c1.4-.9 3.6-.5 4.8.7 1.1 1.1.3 2.5-1.1 2.7-1.6.2-3.4-.2-4.1-1.3-.4-.7-.2-1.6.4-2.1z" fill="#7c2814" opacity="0.72" />
            <ellipse cx="19.6" cy="13.4" rx="3.1" ry="1.9" fill="#8f3218" opacity="0.62" transform="rotate(-14 19.6 13.4)" />
            <path d="M10.4 12.6c1.6-.5 3.6-.2 5.4.5" stroke="#5f1b0d" strokeWidth="1" strokeLinecap="round" opacity="0.52" />
            {/* Polar ice cap */}
            <ellipse cx="15.2" cy="7.1" rx="3.6" ry="1.4" fill="#fff3eb" opacity="0.82" />
            <circle cx="16" cy="16" r="10" fill={`url(#${u('shade')})`} />
          </g>
        </svg>
      );

    case 'jupiter':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={u('base')} cx="35%" cy="30%" r="74%">
              <stop offset="0%" stopColor="#f7e7cf" />
              <stop offset="48%" stopColor="#d9aa7c" />
              <stop offset="84%" stopColor="#9d643d" />
              <stop offset="100%" stopColor="#462816" />
            </radialGradient>
            <radialGradient id={u('shade')} cx="80%" cy="76%" r="64%">
              <stop offset="0%" stopColor="#0f0804" stopOpacity="0.66" />
              <stop offset="100%" stopColor="#0f0804" stopOpacity="0" />
            </radialGradient>
            <clipPath id={u('clip')}>
              <ellipse cx="16" cy="16" rx="11.6" ry="10.8" />
            </clipPath>
          </defs>
          <g clipPath={`url(#${u('clip')})`}>
            <ellipse cx="16" cy="16" rx="11.6" ry="10.8" fill={`url(#${u('base')})`} />
            {/* Equatorial belts & zones */}
            <path d="M3 10.1h26" stroke="#8a5a3c" strokeWidth="2.1" opacity="0.68" />
            <path d="M3 12.6h26" stroke="#f6e7cf" strokeWidth="1.6" opacity="0.62" />
            <path d="M3 15.2h26" stroke="#b8774e" strokeWidth="2.3" opacity="0.72" />
            <path d="M3 17.8h26" stroke="#e9d2b5" strokeWidth="1.4" opacity="0.58" />
            <path d="M3 20.1h26" stroke="#985d3c" strokeWidth="2" opacity="0.66" />
            <path d="M3 22.8h26" stroke="#6c594b" strokeWidth="2.2" opacity="0.48" />
            <path d="M3 7.6h26" stroke="#6b615a" strokeWidth="2.4" opacity="0.44" />
            {/* Great Red Spot */}
            <ellipse cx="18.6" cy="18.9" rx="2.7" ry="1.45" fill="#c04d30" opacity="0.92" />
            <ellipse cx="18.3" cy="18.7" rx="1.6" ry="0.75" fill="#df7454" opacity="0.68" />
            <ellipse cx="16" cy="16" rx="11.6" ry="10.8" fill={`url(#${u('shade')})`} />
          </g>
        </svg>
      );

    case 'saturn':
      return (
        <svg width={size} height={size} viewBox="0 0 36 32" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={u('ring')} x1="0%" y1="30%" x2="100%" y2="70%">
              <stop offset="0%" stopColor="#c7aa78" stopOpacity="0.62" />
              <stop offset="32%" stopColor="#f8e3b0" stopOpacity="0.94" />
              <stop offset="56%" stopColor="#e2c48c" stopOpacity="0.88" />
              <stop offset="78%" stopColor="#c5a46f" stopOpacity="0.68" />
              <stop offset="100%" stopColor="#8b6f47" stopOpacity="0.42" />
            </linearGradient>
            <radialGradient id={u('base')} cx="36%" cy="30%" r="74%">
              <stop offset="0%" stopColor="#fff4d6" />
              <stop offset="46%" stopColor="#e7ca91" />
              <stop offset="82%" stopColor="#a78652" />
              <stop offset="100%" stopColor="#46351d" />
            </radialGradient>
            <radialGradient id={u('shade')} cx="80%" cy="76%" r="64%">
              <stop offset="0%" stopColor="#120c05" stopOpacity="0.64" />
              <stop offset="100%" stopColor="#120c05" stopOpacity="0" />
            </radialGradient>
            <clipPath id={u('sphere')}>
              <ellipse cx="18" cy="16" rx="8.1" ry="7.4" />
            </clipPath>
            <clipPath id={u('backHalf')}>
              <rect x="0" y="0" width="36" height="16" />
            </clipPath>
            <clipPath id={u('frontHalf')}>
              <rect x="0" y="16" width="36" height="16" />
            </clipPath>
          </defs>
          {/* Back ring half (behind planet) */}
          <g transform="rotate(-17 18 16)">
            <g clipPath={`url(#${u('backHalf')})`}>
              <ellipse cx="18" cy="16" rx="16.2" ry="4.9" stroke={`url(#${u('ring')})`} strokeWidth="2.9" opacity="0.72" />
              <ellipse cx="18" cy="16" rx="13.5" ry="4.05" stroke="#18120b" strokeWidth="0.7" opacity="0.58" />
              <ellipse cx="18" cy="16" rx="11.2" ry="3.35" stroke="#ebd09a" strokeWidth="1.2" opacity="0.62" />
            </g>
          </g>
          {/* Planet body */}
          <g clipPath={`url(#${u('sphere')})`}>
            <ellipse cx="18" cy="16" rx="8.1" ry="7.4" fill={`url(#${u('base')})`} />
            <path d="M9 12.6h18" stroke="#c8a872" strokeWidth="1.5" opacity="0.52" />
            <path d="M9 15.1h18" stroke="#fff3d2" strokeWidth="1.2" opacity="0.48" />
            <path d="M9 17.6h18" stroke="#b99660" strokeWidth="1.4" opacity="0.5" />
            <path d="M9 20.1h18" stroke="#8a6e45" strokeWidth="1.5" opacity="0.4" />
            <ellipse cx="18" cy="16" rx="8.1" ry="7.4" fill={`url(#${u('shade')})`} />
          </g>
          {/* Front ring half (in front of planet) */}
          <g transform="rotate(-17 18 16)">
            <g clipPath={`url(#${u('frontHalf')})`}>
              <ellipse cx="18" cy="16" rx="16.2" ry="4.9" stroke={`url(#${u('ring')})`} strokeWidth="2.9" opacity="0.96" />
              <ellipse cx="18" cy="16" rx="13.5" ry="4.05" stroke="#18120b" strokeWidth="0.7" opacity="0.58" />
              <ellipse cx="18" cy="16" rx="11.2" ry="3.35" stroke="#f7e3b7" strokeWidth="1.2" opacity="0.78" />
            </g>
          </g>
        </svg>
      );

    case 'uranus':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={u('halo')} cx="50%" cy="50%" r="50%">
              <stop offset="68%" stopColor="#67e8f9" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#06b6d4" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={u('base')} cx="34%" cy="30%" r="74%">
              <stop offset="0%" stopColor="#dcfcfc" />
              <stop offset="46%" stopColor="#86dde3" />
              <stop offset="82%" stopColor="#3c9aa5" />
              <stop offset="100%" stopColor="#16434d" />
            </radialGradient>
            <radialGradient id={u('shade')} cx="78%" cy="76%" r="64%">
              <stop offset="0%" stopColor="#06191e" stopOpacity="0.56" />
              <stop offset="100%" stopColor="#06191e" stopOpacity="0" />
            </radialGradient>
            <clipPath id={u('leftHalf')}>
              <rect x="0" y="0" width="16" height="32" />
            </clipPath>
            <clipPath id={u('rightHalf')}>
              <rect x="16" y="0" width="16" height="32" />
            </clipPath>
          </defs>
          <circle cx="16" cy="16" r="12.5" fill={`url(#${u('halo')})`} />
          <g transform="rotate(14 16 16)">
            <g clipPath={`url(#${u('leftHalf')})`}>
              <ellipse cx="16" cy="16" rx="3.3" ry="13.2" stroke="#bae6fd" strokeWidth="1.05" opacity="0.55" />
            </g>
          </g>
          <circle cx="16" cy="16" r="9.3" fill={`url(#${u('base')})`} />
          <ellipse cx="13.6" cy="12.8" rx="4.2" ry="2.2" fill="#e0f9fa" opacity="0.28" transform="rotate(-18 13.6 12.8)" />
          <circle cx="16" cy="16" r="9.3" fill={`url(#${u('shade')})`} />
          <g transform="rotate(14 16 16)">
            <g clipPath={`url(#${u('rightHalf')})`}>
              <ellipse cx="16" cy="16" rx="3.3" ry="13.2" stroke="#cffafe" strokeWidth="1.05" opacity="0.72" />
            </g>
          </g>
        </svg>
      );

    case 'neptune':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={u('halo')} cx="50%" cy="50%" r="50%">
              <stop offset="68%" stopColor="#3b82f6" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={u('base')} cx="34%" cy="29%" r="74%">
              <stop offset="0%" stopColor="#7db2ff" />
              <stop offset="40%" stopColor="#2f66e6" />
              <stop offset="78%" stopColor="#16328a" />
              <stop offset="100%" stopColor="#071033" />
            </radialGradient>
            <radialGradient id={u('shade')} cx="80%" cy="76%" r="65%">
              <stop offset="0%" stopColor="#020617" stopOpacity="0.64" />
              <stop offset="100%" stopColor="#020617" stopOpacity="0" />
            </radialGradient>
            <clipPath id={u('clip')}>
              <circle cx="16" cy="16" r="9.6" />
            </clipPath>
          </defs>
          <circle cx="16" cy="16" r="12.6" fill={`url(#${u('halo')})`} />
          <g clipPath={`url(#${u('clip')})`}>
            <circle cx="16" cy="16" r="9.6" fill={`url(#${u('base')})`} />
            <path d="M5.5 11.4c4.5-1.1 9.5.8 14.5-.2 2.4-.5 4.4-.2 6.5.4" stroke="#93c5fd" strokeWidth="1.2" strokeLinecap="round" opacity="0.48" />
            <path d="M5.2 15.8c4.6-.7 9.4 1.1 14.5-.1 2.4-.5 4.6-.3 6.8.3" stroke="#1e3a8a" strokeWidth="2.1" strokeLinecap="round" opacity="0.52" />
            <path d="M6.4 20.1c3.8-.7 8.1.9 12.6-.1" stroke="#60a5fa" strokeWidth="1" strokeLinecap="round" opacity="0.4" />
            <ellipse cx="14.1" cy="16.4" rx="2.3" ry="1.2" fill="#0f2568" opacity="0.72" />
            <circle cx="16" cy="16" r="9.6" fill={`url(#${u('shade')})`} />
          </g>
        </svg>
      );

    case 'pluto':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={u('base')} cx="35%" cy="30%" r="74%">
              <stop offset="0%" stopColor="#efe4d7" />
              <stop offset="48%" stopColor="#c9b49d" />
              <stop offset="82%" stopColor="#7f6753" />
              <stop offset="100%" stopColor="#31241c" />
            </radialGradient>
            <radialGradient id={u('shade')} cx="78%" cy="76%" r="64%">
              <stop offset="0%" stopColor="#0f0906" stopOpacity="0.62" />
              <stop offset="100%" stopColor="#0f0906" stopOpacity="0" />
            </radialGradient>
            <clipPath id={u('clip')}>
              <circle cx="16" cy="16" r="9.4" />
            </clipPath>
          </defs>
          <g clipPath={`url(#${u('clip')})`}>
            <circle cx="16" cy="16" r="9.4" fill={`url(#${u('base')})`} />
            {/* Cthulhu Macula dark equatorial band */}
            <path d="M6.8 17.5c3.4 1.6 7.5 1.1 10.6 0 2.5-.9 4.8-.6 7.8-.2" stroke="#5f4230" strokeWidth="3.2" strokeLinecap="round" opacity="0.58" />
            {/* Tombaugh Regio heart */}
            <path
              d="M16.2 14c1-1.3 3-1.2 3.8 0 .8 1.2.5 2.7-.5 3.6l-3.3 3.2-3.3-3.2c-1-.9-1.3-2.4-.5-3.6.8-1.2 2.8-1.3 3.8 0z"
              fill="#f8efe5"
              opacity="0.88"
            />
            <circle cx="16" cy="16" r="9.4" fill={`url(#${u('shade')})`} />
          </g>
        </svg>
      );

    case 'moon':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={u('base')} cx="32%" cy="28%" r="74%">
              <stop offset="0%" stopColor="#f5f5f4" />
              <stop offset="48%" stopColor="#c9c8c5" />
              <stop offset="82%" stopColor="#777674" />
              <stop offset="100%" stopColor="#262626" />
            </radialGradient>
            <radialGradient id={u('shade')} cx="80%" cy="76%" r="64%">
              <stop offset="0%" stopColor="#09090b" stopOpacity="0.68" />
              <stop offset="100%" stopColor="#09090b" stopOpacity="0" />
            </radialGradient>
            <clipPath id={u('clip')}>
              <circle cx="16" cy="16" r="9.8" />
            </clipPath>
          </defs>
          <g clipPath={`url(#${u('clip')})`}>
            <circle cx="16" cy="16" r="9.8" fill={`url(#${u('base')})`} />
            {/* Lunar maria */}
            <circle cx="12.2" cy="12.6" r="3.4" fill="#858481" opacity="0.58" />
            <circle cx="17.8" cy="13.4" r="2.7" fill="#7c7b78" opacity="0.52" />
            <ellipse cx="14.2" cy="18.2" rx="3.2" ry="2.2" fill="#8c8b88" opacity="0.46" />
            {/* Bright crater rim */}
            <circle cx="18.8" cy="19.6" r="1.4" fill="#6f6e6c" opacity="0.62" />
            <circle cx="18.5" cy="19.3" r="1.2" stroke="#f5f5f4" strokeWidth="0.4" opacity="0.55" />
            <circle cx="10.4" cy="17.2" r="1.1" fill="#737270" opacity="0.5" />
            <circle cx="16" cy="16" r="9.8" fill={`url(#${u('shade')})`} />
          </g>
        </svg>
      );

    default:
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="9.5" fill="#94a3b8" />
        </svg>
      );
  }
};
