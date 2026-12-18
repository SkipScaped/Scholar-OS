import React from 'react';
import type { PixelSpriteId } from '../utils/aiAgents';

export type PixelAgentMood = 'idle' | 'thinking' | 'happy' | 'coding' | 'offline';

interface PixelAgentIconProps {
  sprite: PixelSpriteId;
  color?: string;
  size?: number;
  mood?: PixelAgentMood;
  animated?: boolean;
  className?: string;
}

const DEFAULT_COLORS: Record<PixelSpriteId, string> = {
  claude: '#e07a5f',
  spark: '#f59e0b',
  terminal: '#38bdf8',
  owl: '#a78bfa',
  flask: '#34d399',
  bot: '#fb7185',
  quill: '#60a5fa',
  compass: '#2dd4bf',
};

function renderSpriteGrid(sprite: PixelSpriteId, primary: string, mood: PixelAgentMood, animated: boolean) {
  const dark = mood === 'offline' ? '#64748b' : primary;
  const eyeColor = '#0f172a';
  const hi = mood === 'offline' ? '#cbd5e1' : '#ffffff';
  const eyeCls = animated && mood !== 'offline' ? 'pixel-anim-eye' : undefined;
  const armCls = animated && (mood === 'thinking' || mood === 'happy' || mood === 'coding') ? 'pixel-anim-arm' : undefined;

  switch (sprite) {
    case 'claude':
      // Crisp 12x12 retro block mascot with expressive blinking eyes, waving pixel arms, and 4 stubby legs
      return (
        <>
          {/* Body */}
          <rect x="2" y="3" width="8" height="5" fill={dark} />
          <rect x="3" y="2" width="6" height="1" fill={dark} />
          {/* Side arms */}
          <g className={armCls}>
            <rect x="1" y="4" width="1" height="2" fill={dark} />
            <rect x="10" y="4" width="1" height="2" fill={dark} />
          </g>
          {/* Legs */}
          <rect x="2" y="8" width="1" height="2" fill={dark} />
          <rect x="4" y="8" width="1" height="2" fill={dark} />
          <rect x="7" y="8" width="1" height="2" fill={dark} />
          <rect x="9" y="8" width="1" height="2" fill={dark} />
          {/* Subtle top pixel highlight */}
          <rect x="3" y="2" width="2" height="1" fill={hi} fillOpacity="0.3" />
          {/* Eyes */}
          <g className={eyeCls}>
            <rect x="4" y="4" width="1" height="2" fill={eyeColor} />
            <rect x="7" y="4" width="1" height="2" fill={eyeColor} />
          </g>
          {mood === 'happy' && <rect x="5" y="6" width="2" height="1" fill={eyeColor} />}
        </>
      );

    case 'spark':
      return (
        <>
          <rect x="5" y="1" width="2" height="10" fill={dark} />
          <rect x="1" y="5" width="10" height="2" fill={dark} />
          <rect x="2" y="2" width="2" height="2" fill={dark} />
          <rect x="8" y="2" width="2" height="2" fill={dark} />
          <rect x="2" y="8" width="2" height="2" fill={dark} />
          <rect x="8" y="8" width="2" height="2" fill={dark} />
          <rect x="5" y="5" width="2" height="2" fill={hi} />
        </>
      );

    case 'terminal':
      return (
        <>
          <rect x="1" y="2" width="10" height="8" fill={dark} />
          <rect x="2" y="3" width="8" height="6" fill="#0f172a" />
          <rect x="3" y="4" width="1" height="1" fill={dark} />
          <rect x="4" y="5" width="1" height="1" fill={dark} />
          <rect x="3" y="6" width="1" height="1" fill={dark} />
          <rect x="6" y="6" width="3" height="1" fill={hi} className={eyeCls} />
        </>
      );

    case 'owl':
      return (
        <>
          <rect x="2" y="2" width="2" height="1" fill={dark} />
          <rect x="8" y="2" width="2" height="1" fill={dark} />
          <rect x="2" y="3" width="8" height="6" fill={dark} />
          <rect x="3" y="9" width="2" height="1" fill="#fbbf24" />
          <rect x="7" y="9" width="2" height="1" fill="#fbbf24" />
          <rect x="3" y="4" width="2" height="2" fill={hi} />
          <rect x="7" y="4" width="2" height="2" fill={hi} />
          <g className={eyeCls}>
            <rect x="4" y="5" width="1" height="1" fill={eyeColor} />
            <rect x="8" y="5" width="1" height="1" fill={eyeColor} />
          </g>
          <rect x="5" y="6" width="2" height="1" fill="#fbbf24" />
        </>
      );

    case 'flask':
      return (
        <>
          <rect x="4" y="1" width="4" height="1" fill={hi} />
          <rect x="5" y="2" width="2" height="3" fill={hi} fillOpacity="0.85" />
          <rect x="3" y="5" width="6" height="2" fill={hi} fillOpacity="0.55" />
          <rect x="2" y="7" width="8" height="3" fill={dark} />
          <rect x="3" y="6" width="6" height="1" fill={dark} />
          <rect x="4" y="7" width="1" height="1" fill={hi} fillOpacity="0.8" className={armCls} />
          <rect x="7" y="8" width="1" height="1" fill={hi} fillOpacity="0.6" />
        </>
      );

    case 'bot':
      return (
        <>
          <rect x="5" y="1" width="2" height="1" fill={hi} className={armCls} />
          <rect x="5" y="2" width="2" height="1" fill={dark} />
          <rect x="2" y="3" width="8" height="6" fill={dark} />
          <rect x="1" y="5" width="1" height="2" fill={dark} />
          <rect x="10" y="5" width="1" height="2" fill={dark} />
          <rect x="3" y="4" width="6" height="3" fill="#0f172a" />
          <g className={eyeCls}>
            <rect x="4" y="5" width="1" height="1" fill={hi} />
            <rect x="7" y="5" width="1" height="1" fill={hi} />
          </g>
          <rect x="4" y="8" width="4" height="1" fill={eyeColor} />
          <rect x="3" y="9" width="2" height="1" fill={dark} />
          <rect x="7" y="9" width="2" height="1" fill={dark} />
        </>
      );

    case 'quill':
      return (
        <>
          <rect x="7" y="1" width="3" height="2" fill={dark} />
          <rect x="6" y="2" width="3" height="3" fill={dark} />
          <rect x="4" y="4" width="3" height="3" fill={dark} />
          <rect x="3" y="6" width="2" height="2" fill={dark} />
          <rect x="2" y="8" width="2" height="2" fill={hi} />
          <rect x="1" y="10" width="2" height="1" fill={hi} />
          <rect x="7" y="2" width="1" height="1" fill={hi} fillOpacity="0.6" />
        </>
      );

    case 'compass':
    default:
      return (
        <>
          <rect x="3" y="1" width="6" height="1" fill={dark} />
          <rect x="2" y="2" width="1" height="1" fill={dark} />
          <rect x="9" y="2" width="1" height="1" fill={dark} />
          <rect x="1" y="3" width="1" height="6" fill={dark} />
          <rect x="10" y="3" width="1" height="6" fill={dark} />
          <rect x="2" y="9" width="1" height="1" fill={dark} />
          <rect x="9" y="9" width="1" height="1" fill={dark} />
          <rect x="3" y="10" width="6" height="1" fill={dark} />
          <rect x="6" y="3" width="2" height="2" fill="#fb7185" />
          <rect x="5" y="5" width="2" height="2" fill={hi} />
          <rect x="4" y="7" width="2" height="2" fill={dark} />
        </>
      );
  }
}

export const PixelAgentIcon: React.FC<PixelAgentIconProps> = ({
  sprite,
  color,
  size = 24,
  mood = 'idle',
  animated = true,
  className = '',
}) => {
  const fill = color || DEFAULT_COLORS[sprite] || '#e07a5f';
  const bodyAnim =
    !animated || mood === 'offline'
      ? ''
      : mood === 'thinking'
      ? 'pixel-anim-thinking'
      : mood === 'happy'
      ? 'pixel-anim-happy'
      : mood === 'coding'
      ? 'pixel-anim-coding'
      : 'pixel-anim-idle';

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 12 12"
        className="pixel-art overflow-visible"
        shapeRendering="crispEdges"
      >
        {animated && mood === 'thinking' && (
          <>
            <rect x="1" y="0" width="1" height="1" fill="#fde68a" className="pixel-anim-spark-a" />
            <rect x="10" y="0" width="1" height="1" fill="#7dd3fc" className="pixel-anim-spark-b" />
          </>
        )}
        <g className={bodyAnim}>{renderSpriteGrid(sprite, fill, mood, animated)}</g>
      </svg>
    </span>
  );
};
