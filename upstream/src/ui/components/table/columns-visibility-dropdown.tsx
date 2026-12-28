import type { Data, TableInstance } from 'csdm/ui/components/table/table-types';

type Props<DataType extends Data> = {
  isDisabled: boolean;
  table: TableInstance<DataType>;
  tables?: TableInstance<DataType>[];
};

export function ColumnsVisibilityDropdown<DataType extends Data>(props: Props<DataType>) {
  void props;
  return null;
}
