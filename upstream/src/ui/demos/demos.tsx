import React from 'react';
import { RefreshDemosButton } from 'csdm/ui/demos/action-bar/refresh-demos-button';
import { DemosFilterDropdown } from 'csdm/ui/demos/action-bar/demos-filter-dropdown';
import { FuzzySearchTextInput } from 'csdm/ui/demos/action-bar/fuzzy-search-text-input';
import { AnalyzeNotaAnalyzedDemosButton } from './action-bar/analyze-not-analyzed-demos-button';
import { CurrentFolderSelect } from './current-folder-select';
import { DemosTableProvider } from './table/demos-table-provider';
import { DemosCardGrid } from './demos-card-grid';

export function Demos() {
  return (
    <DemosTableProvider>
      <div className="flex flex-wrap items-center justify-between gap-8 border-b border-b-gray-300 bg-gray-75 px-12 py-8">
        <div className="min-w-0 flex-1">
          <CurrentFolderSelect />
        </div>
        <div className="flex flex-wrap items-center gap-8">
          <AnalyzeNotaAnalyzedDemosButton />
          <RefreshDemosButton />
          <DemosFilterDropdown />
          <FuzzySearchTextInput />
        </div>
      </div>
      <DemosCardGrid />
    </DemosTableProvider>
  );
}
