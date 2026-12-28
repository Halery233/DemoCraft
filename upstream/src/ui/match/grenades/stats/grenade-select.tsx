import React from 'react';
import clsx from 'clsx';
import { useLingui } from '@lingui/react/macro';
import { GrenadeOption } from 'csdm/ui/match/grenades/stats/grenade-option';

type Props = {
  onChange: (grenade: GrenadeOption) => void;
  selectedGrenade: GrenadeOption;
};

export function GrenadeSelect({ onChange, selectedGrenade }: Props) {
  const { t } = useLingui();

  const options: { label: string; value: GrenadeOption }[] = [
    {
      label: t({
        context: 'Grenade name',
        message: 'Flashbang',
      }),
      value: GrenadeOption.Flashbang,
    },
    {
      label: t({
        context: 'Grenade name',
        message: 'HE Grenade',
      }),
      value: GrenadeOption.HE,
    },
    {
      label: t({
        context: 'Grenade name',
        message: 'Fire',
      }),
      value: GrenadeOption.Fire,
    },
    {
      label: t({
        context: 'Grenade name',
        message: 'Smoke',
      }),
      value: GrenadeOption.Smoke,
    },
  ];

  return (
    <div className="inline-flex items-center gap-4 rounded-8 bg-gray-100 p-4">
      {options.map((option) => {
        const isActive = option.value === selectedGrenade;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            className={clsx(
              'cursor-pointer rounded-6 px-12 py-4 text-body-strong transition-colors duration-85',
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
