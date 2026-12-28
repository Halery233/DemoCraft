import React from 'react';
import { ActionBar } from './action-bar';
import { Sidebar } from './sidebar';
import { CurrentMatch } from './current-match';

export function LastMatches() {
  return (
    <div className="flex flex-1 overflow-hidden">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <ActionBar />
        <CurrentMatch />
      </div>
    </div>
  );
}
