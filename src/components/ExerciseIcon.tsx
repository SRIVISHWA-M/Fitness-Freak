import React from 'react';
import { ExerciseIconKey } from '../types/workout';

interface ExerciseIconProps {
  icon: ExerciseIconKey;
  size?: number;
  completed?: boolean;
}

export const ExerciseIcon: React.FC<ExerciseIconProps> = ({
  icon,
  size = 24,
  completed = false,
}) => {
  const color = completed ? '#22c55e' : '#e4e4e7';

  const renderGlyph = () => {
    switch (icon) {
      case 'squat':
        return (
          <g stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <circle cx="12" cy="5" r="2.2" />
            <path d="M9 10l3-1 3 1" />
            <path d="M12 9v4l-4 3v5" />
            <path d="M12 13l4 3v5" />
          </g>
        );
      case 'bridge':
        return (
          <g stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <circle cx="5" cy="16" r="2" />
            <path d="M7 16l6-5 5 5v4" />
            <path d="M13 11l4-4" />
            <path d="M3 20h18" />
          </g>
        );
      case 'wall-sit':
        return (
          <g stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <path d="M5 4v16" />
            <circle cx="9" cy="7" r="2" />
            <path d="M9 9v5h5v6" />
            <path d="M9 12h4" />
          </g>
        );
      case 'calf':
        return (
          <g stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <path d="M9 4v9l2 4v3" />
            <path d="M15 4v9l-1 4v3" />
            <path d="M7 20h10" />
            <path d="M12 11l3-3m-3 3l-3-3" />
          </g>
        );
      case 'plank':
        return (
          <g stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <circle cx="18.5" cy="10" r="2" />
            <path d="M16 12l-10 4-3 2" />
            <path d="M15 13v5" />
            <path d="M3 18h18" />
          </g>
        );
      case 'pushup':
        return (
          <g stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <circle cx="18" cy="9" r="2" />
            <path d="M16 11l-11 4" />
            <path d="M15 12v6" />
            <path d="M5 15l-2 3" />
          </g>
        );
      case 'lunge':
        return (
          <g stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <circle cx="12" cy="5" r="2" />
            <path d="M12 7v6l-5 2v5" />
            <path d="M12 13l5 3-2 4" />
          </g>
        );
      case 'dumbbell':
        return (
          <g stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <path d="M6.5 7v10" />
            <path d="M17.5 7v10" />
            <path d="M4 9v6" />
            <path d="M20 9v6" />
            <path d="M6.5 12h11" />
          </g>
        );
      case 'core':
      default:
        return (
          <g stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <circle cx="12" cy="12" r="7" />
            <path d="M12 8v4l3 2" />
          </g>
        );
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      {renderGlyph()}
    </svg>
  );
};

