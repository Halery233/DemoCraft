import React from 'react';
import { useLocation } from 'react-router';
import { Trans } from '@lingui/react/macro';
import { LeftBarLink } from 'csdm/ui/left-bar/left-bar-link';
import { RoutePath } from 'csdm/ui/routes-paths';
import { CalendarIcon } from 'csdm/ui/icons/calendar-icon';

export function DemosLink() {
  const { pathname } = useLocation();
  const isActive = pathname.startsWith(RoutePath.Demos) || pathname.startsWith(RoutePath.Matches);

  return (
    <LeftBarLink
      icon={<CalendarIcon />}
      tooltip={<Trans context="Tooltip">Matches</Trans>}
      url={RoutePath.Demos}
      isActiveOverride={isActive}
    />
  );
}
