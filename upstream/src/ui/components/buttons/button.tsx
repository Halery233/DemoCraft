import type { ButtonHTMLAttributes, MouseEventHandler, ReactNode } from 'react';
import React from 'react';
import clsx from 'clsx';

export const ButtonVariant = {
  Default: 'default',
  Primary: 'primary',
  Danger: 'danger',
} as const;

export type ButtonVariant = (typeof ButtonVariant)[keyof typeof ButtonVariant];

export type Props = {
  ref?: React.Ref<HTMLButtonElement>;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  isDisabled?: boolean;
  children: ReactNode;
  variant?: ButtonVariant;
  type?: ButtonHTMLAttributes<HTMLButtonElement>['type'];
  form?: string;
};

export function Button({
  children,
  ref,
  isDisabled,
  onClick,
  variant = ButtonVariant.Default,
  type = 'button',
  ...props
}: Props) {
  const handleClick = (event: React.MouseEvent<HTMLButtonElement, MouseEvent>) => {
    if (!onClick || event.detail > 1) {
      return;
    }

    onClick(event);
  };

  return (
    <button
      ref={ref}
      className={clsx(
        'relative flex h-[36px] cursor-pointer items-center gap-8 rounded-full border border-transparent px-16 text-caption leading-none font-medium whitespace-nowrap transition-all duration-85 active:scale-[0.98] aria-disabled:cursor-not-allowed aria-disabled:border-transparent aria-disabled:opacity-40',
        {
          [ButtonVariant.Default]:
            'border-gray-300/60 bg-gray-100 text-gray-800 hover:bg-gray-200 hover:text-gray-900 active:bg-gray-300',
          [ButtonVariant.Danger]:
            'border-red-500/30 bg-red-600/15 text-red-400 hover:bg-red-600 hover:text-white active:bg-red-700',
          [ButtonVariant.Primary]: 'bg-gray-900 font-semibold text-gray-50 hover:opacity-90 active:opacity-80',
        }[variant],
      )}
      aria-disabled={isDisabled}
      type={type}
      onClick={isDisabled ? undefined : handleClick}
      {...props}
    >
      {children}
    </button>
  );
}
