import React from 'react';
import { BarChart3, Dumbbell, Home, User } from 'lucide-react';
import { NavTab } from '../types/workout';

interface BottomNavProps {
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
}

const ITEMS: { id: NavTab; label: string; Icon: React.FC<{ size?: number }> }[] = [
  { id: 'home', label: 'Home', Icon: Home },
  { id: 'workouts', label: 'Workouts', Icon: Dumbbell },
  { id: 'progress', label: 'Progress', Icon: BarChart3 },
  { id: 'profile', label: 'Profile', Icon: User },
];

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onSelect }) => {
  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      {ITEMS.map(({ id, label, Icon }) => {
        const isActive = activeTab === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onSelect(id)}
            className={`bottom-nav-item ${isActive ? 'active' : ''}`}
            aria-current={isActive ? 'page' : undefined}
          >
            <Icon size={21} />
            <span>{label}</span>
          </button>
        );
      })}
    </nav>
  );
};

