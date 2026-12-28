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
        'relative flex h-32 cursor-pointer items-center gap-4 rounded-8 border border-transparent px-12 text-caption leading-none whitespace-nowrap transition-colors duration-85 aria-disabled:cursor-not-allowed aria-disabled:opacity-45',
        {
          [ButtonVariant.Default]:
            'bg-gray-100 text-gray-800 hover:bg-gray-200 hover:text-gray-900 active:bg-gray-300 focus-visible:outline-hidden',
          [ButtonVariant.Danger]: 'bg-red-600 text-white hover:bg-red-700 active:bg-red-500',
          [ButtonVariant.Primary]: 'bg-blue-600 text-white hover:bg-blue-700 active:bg-blue-700',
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
