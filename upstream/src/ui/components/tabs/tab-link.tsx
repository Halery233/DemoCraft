import type { ReactNode } from 'react';
import React from 'react';
import { NavLink, useLocation } from 'react-router';

type Props = {
  url: string;
  children: ReactNode;
  end?: boolean;
};

export function TabLink({ children, url, end = true }: Props) {
  const { state } = useLocation();

  return (
    <NavLink
      to={url}
      end={end}
      state={state}
      className={({ isActive }) => {
        return `relative flex h-32 items-center rounded-full px-12 no-underline text-caption font-medium transition-all duration-85 min-w-fit ${
          isActive ? 'bg-gray-900 font-semibold text-gray-50' : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900'
        }`;
      }}
    >
      {children}
    </NavLink>
  );
}
