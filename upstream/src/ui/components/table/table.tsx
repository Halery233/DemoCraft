import React from 'react';
import clsx from 'clsx';
import type { Data, TableInstance } from './table-types';
import { ArrowDownLongIcon } from 'csdm/ui/icons/arrow-down-long-icon';
import { ArrowUpLongIcon } from 'csdm/ui/icons/arrow-up-long-icon';
import { lastArrayItem } from 'csdm/common/array/last-array-item';

type Props<DataType extends Data> = {
  table: TableInstance<DataType>;
};

const FIXED_COLUMN_WIDTHS: Record<string, number> = {
  tags: 28,
  bans: 28,
  status: 40,
  avatar: 40,
  rank: 68,
  'faceit-rank': 92,
  game: 56,
  source: 76,
};

function isFixedColumn<DataType extends Data>(
  column: ReturnType<TableInstance<DataType>['getOrderedColumns']>[number],
) {
  if (column.noPadding === true) {
    return true;
  }
  const fixedWidth = FIXED_COLUMN_WIDTHS[column.id];
  return fixedWidth !== undefined && column.width <= Math.max(fixedWidth, 96);
}

export function Table<DataType extends Data>({ table }: Props<DataType>) {
  const rows = table.getRows();
  const orderedColumns = table.getOrderedColumns();
  const visibleColumns = orderedColumns.filter((column) => table.isColumnVisible(column.id));
  const flexTotalWeight = visibleColumns.reduce((sum, column) => {
    if (isFixedColumn(column)) {
      return sum;
    }
    return sum + Math.max(40, table.getColumnWidth(column.id) ?? 100);
  }, 0);
  const virtualItems = table.getVirtualItems();
  const totalSize = table.getTotalSize();
  const paddingTop = virtualItems.length > 0 ? virtualItems[0].start : 0;
  const paddingBottom = virtualItems.length > 0 ? totalSize - lastArrayItem(virtualItems).end : 0;
  const tableStyle = {
    '--virtualPaddingTop': `${paddingTop}px`,
    '--virtualPaddingBottom': `${paddingBottom}px`,
  } as React.CSSProperties;

  return (
    <div className="size-full overflow-auto will-change-scroll" {...table.getWrapperProps()}>
      <table
        className="w-full table-fixed border-collapse border-spacing-0 outline-hidden"
        style={tableStyle}
        tabIndex={0}
        role="presentation"
        aria-rowcount={rows.length}
        {...table.getTableProps()}
      >
        <thead>
          <tr>
            {orderedColumns.map((column, index) => {
              if (!table.isColumnVisible(column.id)) {
                return null;
              }

              const dragEnabled = column.allowMove !== false;
              const sortEnabled = column.allowSort !== false;
              const fixed = isFixedColumn(column);
              const columnWidth = fixed
                ? Math.max(FIXED_COLUMN_WIDTHS[column.id] ?? 0, Math.max(24, table.getColumnWidth(column.id) ?? 48))
                : Math.max(40, table.getColumnWidth(column.id) ?? 100);
              const style: React.CSSProperties = fixed
                ? { width: `${columnWidth}px` }
                : {
                    width: flexTotalWeight > 0 ? `${(columnWidth / flexTotalWeight) * 100}%` : `${columnWidth}px`,
                  };

              const renderSortIndicator = () => {
                const sortDirection = table.getColumnSortDirection(column.id);
                if (!sortEnabled || sortDirection === undefined) {
                  return null;
                }

                return (
                  <div className="pl-4">
                    {sortDirection === 'desc' ? <ArrowDownLongIcon height={14} /> : <ArrowUpLongIcon height={14} />}
                  </div>
                );
              };

              const { resizerProps, hasDragOver, sortProps, dragProps, ...columnProps } = table.getColumnProps(
                column,
                index,
              );
              void resizerProps;

              return (
                <th
                  key={column.id}
                  className={clsx(
                    'sticky top-0 z-1 h-32 bg-gray-75 p-0 text-gray-600 outline-hidden',
                    sortEnabled ? 'cursor-pointer hover:text-gray-900' : 'cursor-default',
                    dragEnabled ? 'drag-element' : 'drag-none',
                  )}
                  id={column.id}
                  style={style}
                  title={column.headerTooltip}
                  {...(dragEnabled && dragProps)}
                  {...(sortEnabled && sortProps)}
                  {...columnProps}
                >
                  <div
                    className={clsx(
                      'relative flex h-full items-center justify-between border-b border-gray-300/40 px-8',
                      hasDragOver ? 'border-l-2 border-l-blue-500' : 'border-l-transparent',
                    )}
                  >
                    <span
                      className={clsx(
                        'flex-1 truncate text-caption',
                        column.textAlign === 'right' ? 'text-right' : 'text-left',
                      )}
                    >
                      {column.headerText}
                    </span>
                    {renderSortIndicator()}
                  </div>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="before:block before:pt-(--virtualPaddingTop) before:content-[''] after:block after:pb-(--virtualPaddingBottom) after:content-['']">
          {table.getVirtualItems().map((item, index) => {
            const row = rows[item.index];
            const rowIndex = item.index;
            const rowId = table.getRowId(row);
            const isSelected = table.isRowSelected(rowId);
            const rowProps = table.getRowProps(rowId, row, rowIndex);
            const isSelectionEnabled = table.isSelectionEnabled();

            return (
              <tr
                className={clsx(
                  'h-(--table-row-height) outline-hidden transition-colors duration-85',
                  isSelected
                    ? 'bg-gray-100!'
                    : isSelectionEnabled
                      ? 'bg-transparent hover:bg-gray-100/70!'
                      : 'hover:bg-gray-100/60',
                )}
                key={rowId}
                role="row"
                tabIndex={index}
                aria-rowindex={index + 1}
                {...rowProps}
              >
                {orderedColumns.map((column) => {
                  if (!table.isColumnVisible(column.id)) {
                    return null;
                  }

                  const { accessor, formatter, Cell } = column;
                  const value = typeof accessor === 'string' ? row[accessor] : accessor(row);
                  const formattedValue = typeof formatter === 'function' ? formatter(value) : (value as string);

                  return (
                    <td
                      key={column.id}
                      className={clsx(
                        'max-w-0 selectable truncate overflow-hidden tabular-nums',
                        column.textAlign === 'right' ? 'text-right' : 'text-left',
                        column.noPadding ? 'p-0' : 'px-8',
                      )}
                      title={column.showTooltip ? String(formattedValue) : undefined}
                    >
                      {Cell ? <Cell data={row} rowIndex={index} noPadding={column.noPadding} /> : formattedValue}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
