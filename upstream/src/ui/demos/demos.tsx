import React, { useState } from 'react';
import { DemosTableProvider } from './table/demos-table-provider';
import { DemosCardGrid } from './demos-card-grid';

export function Demos() {
  const [showAllMatches, setShowAllMatches] = useState(false);
  const [mapFilter, setMapFilter] = useState<string | undefined>(undefined);

  const openAllMatches = (nextMapFilter?: string) => {
    setMapFilter(nextMapFilter);
    setShowAllMatches(true);
  };

  const backToOverview = () => {
    setMapFilter(undefined);
    setShowAllMatches(false);
  };

  return (
    <DemosTableProvider>
      <DemosCardGrid
        showAllMatches={showAllMatches}
        mapFilter={mapFilter}
        onOpenAllMatches={openAllMatches}
        onBackToOverview={backToOverview}
        onClearMapFilter={() => setMapFilter(undefined)}
      />
    </DemosTableProvider>
  );
}
