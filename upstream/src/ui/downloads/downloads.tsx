import React from 'react';
import { Outlet } from 'react-router';
import { DemoHubTabs } from './demo-hub-tabs';

export function Downloads() {
  return (
    <>
      <DemoHubTabs />
      <Outlet />
    </>
  );
}
