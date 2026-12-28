import type { ReactNode } from 'react';
import React from 'react';
import { NavLink } from 'react-router';
import clsx from 'clsx';
import { LeftBarTooltip } from './left-bar-tooltip';
import { useLeftBarCollapsed } from './left-bar-context';

type Props = {
  icon: ReactNode;
  tooltip: ReactNode;
  url: string;
  end?: boolean;
  isActiveOverride?: boolean;
  onClick?: (event: React.MouseEvent<HTMLAnchorElement, MouseEvent>) => void;
  onContextMenu?: (event: React.MouseEvent<HTMLAnchorElement, MouseEvent>) => void;
};

export function LeftBarLink({ url, tooltip, icon, end, isActiveOverride, onClick, onContextMenu }: Props) {
  const isCollapsed = useLeftBarCollapsed();

  const link = (
    <NavLink
      to={url}
      end={end}
      onClick={onClick}
      onContextMenu={onContextMenu}
      className={({ isActive }) => {
        const active = isActiveOverride ?? isActive;
        return clsx(
          'flex w-full items-center rounded-8 no-underline outline-hidden transition-colors duration-85',
          isCollapsed ? 'justify-center p-10' : 'gap-10 px-10 py-8',
          active ? 'bg-blue-600/12 text-blue-600' : 'text-gray-700 hover:bg-gray-200/70 hover:text-gray-900',
        );
      }}
    >
      <span className="flex size-20 shrink-0 items-center justify-center">{icon}</span>
      {!isCollapsed && <span className="truncate text-body-strong">{tooltip}</span>}
    </NavLink>
  );

  if (isCollapsed) {
    return <LeftBarTooltip content={tooltip}>{link}</LeftBarTooltip>;
  }

  return link;
}
