import type { ReactNode } from 'react';
import React, { useState } from 'react';
import { ChevronDownIcon } from 'csdm/ui/icons/chevron-down-icon';
import { Button } from './buttons/button';
import { useOutsideClick } from 'csdm/ui/hooks/use-outside-click';

type Props = {
  togglerContent: ReactNode;
  children: ReactNode;
  isDisabled?: boolean;
};

export function Dropdown({ togglerContent, children, isDisabled = false }: Props) {
  const [isOpened, setIsOpened] = useState(false);
  const content = useOutsideClick<HTMLDivElement>((event) => {
    if (!isOpened) {
      return;
    }
    event.stopPropagation();
    setIsOpened(false);
  });
  const onClick = () => {
    setIsOpened((isOpened) => !isOpened);
  };

  return (
    <div className="relative">
      <Button isDisabled={isDisabled} onClick={onClick}>
        {togglerContent}
        <div className="ml-8 flex items-center">
          <ChevronDownIcon className="size-16" />
        </div>
      </Button>
      <div ref={content}>
        {isOpened && (
          <div className="absolute right-0 z-2 mt-8">
            <div className="flex flex-col overflow-hidden rounded-12 border border-gray-300/70 bg-gray-75 p-4 shadow-2xl">
              {children}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
