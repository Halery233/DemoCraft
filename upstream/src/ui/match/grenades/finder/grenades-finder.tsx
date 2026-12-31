import React, { useRef } from 'react';
import type { Map } from 'csdm/common/types/map';
import { GrenadeNameSelect } from './grenade-name-select';
import type { GrenadeThrow } from 'csdm/common/types/grenade-throw';
import { useFilteredGrenadesThrow } from './use-filtered-grenades-throw';
import { FinderRoundsSelect } from './rounds-select';
import { FinderPlayerSelect } from './players-select';
import { useBuildGrenadeDrawings } from './drawing/build-grenade-drawings';
import { drawGrenadeDrawings } from './drawing/draw-grenade-drawings';
import { GrenadesFinderContextMenu } from './context-menu';
import { FinderSideSelect } from './side-select';
import { useCounterStrike } from 'csdm/ui/hooks/use-counter-strike';
import { CounterStrikeRunningDialog } from 'csdm/ui/components/dialogs/counter-strike-running-dialog';
import { useCurrentMatch } from 'csdm/ui/match/use-current-match';
import { useContextMenu } from 'csdm/ui/components/context-menu/use-context-menu';
import { useDialog } from 'csdm/ui/components/dialogs/use-dialog';
import type { TableInstance } from 'csdm/ui/components/table/table-types';
import { Table } from 'csdm/ui/components/table/table';
import { useTable } from 'csdm/ui/components/table/use-table';
import { useGrenadesFinderColumns } from './use-grenades-finder-columns';
import { useMapCanvas } from 'csdm/ui/hooks/use-map-canvas';

function getRowId(grenadeThrow: GrenadeThrow): string {
  return grenadeThrow.id;
}

type Props = {
  map: Map;
  grenadesThrow: GrenadeThrow[];
};

export function GrenadesFinder({ map, grenadesThrow }: Props) {
  const match = useCurrentMatch();
  const { watchDemo, isKillCsRequired } = useCounterStrike();
  const { showDialog } = useDialog();
  const { showContextMenu } = useContextMenu();
  const hoveredIdRef = useRef<string | undefined>(undefined);
  const filteredGrenadesThrow = useFilteredGrenadesThrow(grenadesThrow);
  const buildGrenadeDrawings = useBuildGrenadeDrawings();
  const { setCanvas, interactiveCanvas } = useMapCanvas({
    map,
    game: match.game,
    draw: async (interactiveCanvas, context) => {
      const drawings = await buildGrenadeDrawings(filteredGrenadesThrow, selectedGrenadeThrow?.id, interactiveCanvas);
      drawGrenadeDrawings(drawings, context, interactiveCanvas, hoveredIdRef);
    },
    onClick: () => {
      if (hoveredIdRef.current) {
        table.selectRow(hoveredIdRef.current);
        table.scrollToRow(hoveredIdRef.current);
      } else {
        table.deselectAll();
      }
    },
    onContextMenu: (event) => {
      if (hoveredIdRef.current === undefined) {
        return;
      }

      table.selectRow(hoveredIdRef.current);
      table.scrollToRow(hoveredIdRef.current);
      const grenadeThrow = filteredGrenadesThrow.find((grenade) => {
        return grenade.id === hoveredIdRef.current;
      });

      showContextMenu(event, <GrenadesFinderContextMenu grenadeThrow={grenadeThrow} onWatchClick={onWatchClick} />);
    },
  });
  const { canvasSize, setWrapper } = interactiveCanvas;

  const watchGrenadeThrow = async () => {
    if (selectedGrenadeThrow === undefined) {
      return;
    }

    await watchDemo({
      demoPath: match.demoFilePath,
      startTick: selectedGrenadeThrow.tick - match.tickrate * 5,
      focusSteamId: selectedGrenadeThrow.throwerSteamId,
    });
  };

  const onWatchClick = async () => {
    const shouldKillCs = await isKillCsRequired();
    if (shouldKillCs) {
      showDialog(<CounterStrikeRunningDialog onConfirmClick={watchGrenadeThrow} />);
    } else {
      await watchGrenadeThrow();
    }
  };

  const onContextMenu = (event: MouseEvent, table: TableInstance<GrenadeThrow>) => {
    const grenadesThrow = table.getSelectedRows();
    if (grenadesThrow.length > 0) {
      showContextMenu(event, <GrenadesFinderContextMenu grenadeThrow={grenadesThrow[0]} onWatchClick={onWatchClick} />);
    }
  };

  const columns = useGrenadesFinderColumns();
  const table = useTable<GrenadeThrow>({
    data: filteredGrenadesThrow,
    columns,
    getRowId,
    rowSelection: 'single',
    onContextMenu,
  });
  const selectedGrenadeThrow = table.getSelectedRows()[0] ?? undefined;

  return (
    <div className="flex min-h-0 flex-1 gap-16 overflow-hidden">
      <aside className="flex w-[440px] shrink-0 flex-col gap-12 overflow-hidden">
        <section className="flex flex-col gap-10 rounded-16 border border-gray-300/35 bg-gray-75 p-16">
          <GrenadeNameSelect />
          <div className="flex items-center justify-between gap-8 border-t border-t-gray-200 pt-10">
            <FinderSideSelect />
          </div>
          <div className="border-t border-t-gray-200 pt-10">
            <FinderPlayerSelect />
          </div>
          <div className="border-t border-t-gray-200 pt-10">
            <FinderRoundsSelect />
          </div>
        </section>
        <section className="min-h-0 flex-1 overflow-hidden rounded-16 border border-gray-300/35 bg-gray-75">
          <Table<GrenadeThrow> table={table} />
        </section>
      </aside>
      <div
        className="relative flex min-h-0 flex-1 overflow-hidden rounded-16 border border-gray-300/35 bg-gray-75"
        ref={setWrapper}
      >
        <div className="absolute top-0 size-full overflow-hidden">
          <canvas ref={(el) => setCanvas(el)} width={canvasSize.width} height={canvasSize.height} />
        </div>
      </div>
    </div>
  );
}
