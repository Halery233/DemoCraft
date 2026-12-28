import React from 'react';
import { Navigate } from 'react-router';
import { buildMatchPath } from 'csdm/ui/routes-paths';
import { DemoWithValveMatch } from './demo-with-valve-match';
import type { DemoWithValveMatchData } from './demo-with-valve-match';
import { DemoWithoutValveMatch } from './demo-without-valve-match';
import { useCurrentDemo } from './use-current-demo';
import { useIsDemoInDatabase } from './use-is-demo-in-database';

export function Demo() {
  const demo = useCurrentDemo();
  const isDemoInDatabase = useIsDemoInDatabase();

  if (isDemoInDatabase(demo.checksum)) {
    return <Navigate to={buildMatchPath(demo.checksum)} replace={true} />;
  }

  if (demo.valveMatch !== undefined) {
    return <DemoWithValveMatch demo={demo as DemoWithValveMatchData} />;
  }

  return <DemoWithoutValveMatch />;
}
