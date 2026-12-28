import React from 'react';
import { Content } from 'csdm/ui/components/content';
import { DemoHeroHeader } from './demo-hero-header';
import { DemoMatchStatus } from './demo-match-status';
import { useCurrentDemo } from './use-current-demo';

export function DemoWithoutValveMatch() {
  const demo = useCurrentDemo();

  return (
    <Content>
      <DemoHeroHeader demo={demo} />
      <div className="rounded-12 bg-gray-75 p-16">
        <DemoMatchStatus demo={demo} />
      </div>
    </Content>
  );
}
