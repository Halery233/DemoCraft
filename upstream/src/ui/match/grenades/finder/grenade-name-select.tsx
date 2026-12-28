import React from 'react';
import clsx from 'clsx';
import { useLingui } from '@lingui/react/macro';
import { GrenadeName } from 'csdm/common/types/counter-strike';
import { useDispatch } from 'csdm/ui/store/use-dispatch';
import { grenadeNameChanged } from 'csdm/ui/match/grenades/finder/grenades-finder-actions';
import { useSelectedGrenadeName } from 'csdm/ui/match/grenades/finder/use-selected-grenade-name';

export function GrenadeNameSelect() {
  const dispatch = useDispatch();
  const selectedGrenadeName = useSelectedGrenadeName();
  const { t } = useLingui();

  const options: { label: string; value: GrenadeName }[] = [
    {
      label: t({
        context: 'Grenade name',
        message: 'Smoke',
      }),
      value: GrenadeName.Smoke,
    },
    {
      label: t({
        context: 'Grenade name',
        message: 'Flashbang',
      }),
      value: GrenadeName.Flashbang,
    },
    {
      label: t({
        context: 'Grenade name',
        message: 'HE Grenade',
      }),
      value: GrenadeName.HE,
    },
    {
      label: t({
        context: 'Grenade name',
        message: 'Molotov',
      }),
      value: GrenadeName.Molotov,
    },
    {
      label: t({
        context: 'Grenade name',
        message: 'Incendiary',
      }),
      value: GrenadeName.Incendiary,
    },
    {
      label: t({
        context: 'Grenade name',
        message: 'Decoy',
      }),
      value: GrenadeName.Decoy,
    },
  ];

  const onChange = (grenadeName: GrenadeName) => {
    dispatch(grenadeNameChanged({ grenadeName }));
  };

  return (
    <div className="flex flex-wrap items-center gap-4 rounded-8 bg-gray-100 p-4">
      {options.map((option) => {
        const isActive = option.value === selectedGrenadeName;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            className={clsx(
              'cursor-pointer rounded-6 px-10 py-4 text-caption transition-colors duration-85',
              isActive ? 'bg-blue-600 text-white' : 'text-gray-700 hover:bg-gray-200 hover:text-gray-900',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
