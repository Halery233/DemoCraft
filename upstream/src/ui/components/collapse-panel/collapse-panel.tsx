import clsx from 'clsx';
import React, { useEffect, useRef, useState, type ReactNode } from 'react';

type Props = {
  header: ReactNode;
  children: ReactNode;
  isEnabled?: boolean;
};

export function CollapsePanel({ header, children, isEnabled = true }: Props) {
  const [isContentVisible, setIsContentVisible] = useState(false);
  const [height, setHeight] = useState(0);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isContentVisible && contentRef.current) {
      setHeight(contentRef.current.scrollHeight);
    } else {
      setHeight(0);
    }
  }, [isContentVisible, children]);

  return (
    <div className="overflow-hidden rounded-16 border border-gray-300/45 bg-gray-75">
      <div
        className={clsx(
          'flex items-center px-16 py-12 transition-colors duration-85',
          isEnabled && 'cursor-pointer hover:bg-gray-100/70',
        )}
        onClick={() => {
          if (isEnabled) {
            setIsContentVisible((prevIsVisible) => !prevIsVisible);
          }
        }}
      >
        {header}
      </div>
      <div
        ref={contentRef}
        className="overflow-hidden transition-[height] duration-200 ease-linear"
        style={{
          height: `${height}px`,
        }}
      >
        <div className="flex flex-col overflow-auto border-t border-gray-300/40 bg-gray-75 px-16 py-12">{children}</div>
      </div>
    </div>
  );
}
