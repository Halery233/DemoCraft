import React, { cloneElement, useState } from 'react';
import ReactDOM from 'react-dom';
import {
  autoUpdate,
  flip,
  offset,
  shift,
  useFloating,
  useHover,
  useInteractions,
  useMergeRefs,
  useRole,
} from '@floating-ui/react';

type Props = {
  label: React.ReactNode;
  shortcut?: string;
  placement?: 'top' | 'bottom' | 'left' | 'right';
  children: React.ReactElement<Record<string, unknown>>;
};

export function EditorTooltip({ label, shortcut, placement = 'top', children }: Props) {
  const [open, setOpen] = useState(false);

  const { x, y, strategy, refs, context } = useFloating({
    placement,
    open,
    onOpenChange: setOpen,
    middleware: [offset(8), flip(), shift({ padding: 8 })],
    whileElementsMounted: autoUpdate,
  });

  const { getReferenceProps, getFloatingProps } = useInteractions([
    useHover(context, {
      delay: { open: 260, close: 0 },
    }),
    useRole(context, { role: 'tooltip' }),
  ]);

  const mergedRef = useMergeRefs([refs.setReference, children.props.ref as React.Ref<Element> | undefined]);
  const { setFloating } = refs;

  return (
    <>
      {cloneElement(children, getReferenceProps({ ...children.props, ref: mergedRef }))}
      {open &&
        ReactDOM.createPortal(
          <div
            ref={setFloating}
            style={{ position: strategy, top: y, left: x }}
            className="pointer-events-none z-50 flex items-center gap-8 rounded-8 bg-gray-100/95 px-8 py-4 text-[11px] font-medium text-gray-900 shadow-md ring-1 ring-gray-300/80 select-none"
            {...getFloatingProps()}
          >
            <span>{label}</span>
            {shortcut && (
              <kbd className="rounded-4 bg-gray-200 px-4 py-px font-sans text-[10px] font-normal text-gray-700">
                {shortcut}
              </kbd>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
