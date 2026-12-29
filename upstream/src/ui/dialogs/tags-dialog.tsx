import React, { useState } from 'react';
import { Trans, useLingui } from '@lingui/react/macro';
import clsx from 'clsx';
import type { Tag } from 'csdm/common/types/tag';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from 'csdm/ui/dialogs/dialog';
import { useTags } from 'csdm/ui/tags/use-tags';
import { useDialog } from 'csdm/ui/components/dialogs/use-dialog';
import { CloseButton } from 'csdm/ui/components/buttons/close-button';
import { SaveButton } from '../components/buttons/save-button';
import { Button } from 'csdm/ui/components/buttons/button';
import { TextInput } from 'csdm/ui/components/inputs/text-input';
import { ColorPicker } from 'csdm/ui/components/inputs/color-picker';
import { useWebSocketClient } from 'csdm/ui/hooks/use-web-socket-client';
import { RendererClientMessageName } from 'csdm/server/messages/renderer-client-message-name';
import { useDispatch } from 'csdm/ui/store/use-dispatch';
import { tagInserted } from 'csdm/ui/tags/tags-actions';
import { useShowToast } from 'csdm/ui/components/toasts/use-show-toast';
import { useGetTagErrorMessageFromError } from 'csdm/ui/settings/tags/use-get-tag-error-message-from-error';
import { areArraysValuesTheSame } from 'csdm/common/array/are-arrays-values-the-same';

const QUICK_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#64748b'] as const;

type Props = {
  defaultTagIds: string[];
  onTagIdsUpdated: (tagIds: string[]) => void;
};

export function TagsDialog({ defaultTagIds, onTagIdsUpdated }: Props) {
  const { t } = useLingui();
  const tags = useTags();
  const { hideDialog } = useDialog();
  const client = useWebSocketClient();
  const dispatch = useDispatch();
  const showToast = useShowToast();
  const getErrorMessage = useGetTagErrorMessageFromError();

  const [selectedTags, setSelectedTags] = useState(defaultTagIds);
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState<string>(QUICK_COLORS[0]);
  const [isCreating, setIsCreating] = useState(false);

  const submit = () => {
    const changed = !areArraysValuesTheSame(selectedTags, defaultTagIds);
    if (changed) {
      onTagIdsUpdated(selectedTags);
    }
    hideDialog();
  };

  const onDialogEnterPressed = (event: React.KeyboardEvent) => {
    if (event.target instanceof HTMLElement && event.target.tagName === 'INPUT') {
      return;
    }
    submit();
  };

  const createTag = async () => {
    const trimmed = newTagName.trim();
    if (!trimmed || isCreating) {
      return;
    }
    setIsCreating(true);
    try {
      const payload: Omit<Tag, 'id'> = {
        name: trimmed,
        color: newTagColor,
      };
      const tag: Tag = await client.send({
        name: RendererClientMessageName.InsertTag,
        payload,
      });
      dispatch(tagInserted({ tag }));
      setSelectedTags((prev) => (prev.includes(tag.id) ? prev : [...prev, tag.id]));
      setNewTagName('');
      const nextColorIndex =
        (QUICK_COLORS.indexOf(newTagColor as (typeof QUICK_COLORS)[number]) + 1) % QUICK_COLORS.length;
      setNewTagColor(QUICK_COLORS[nextColorIndex]);
    } catch (error) {
      const errorMessage = getErrorMessage(error);
      showToast({
        id: 'add-tag-inline-error',
        content: errorMessage,
        type: 'error',
      });
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <Dialog onEnterPressed={onDialogEnterPressed}>
      <DialogHeader>
        <DialogTitle>
          <Trans>Tags</Trans>
        </DialogTitle>
      </DialogHeader>
      <DialogContent>
        <div className="flex w-[524px] max-w-full flex-col gap-16">
          <div className="flex max-h-[260px] flex-wrap gap-8 overflow-auto">
            {tags.map((tag) => {
              const isSelected = selectedTags.some((tagId) => {
                return tagId === tag.id;
              });
              const displayName =
                tag.name === 'To watch' ? t`To watch` : tag.name === 'Watched' ? t`Watched` : tag.name;

              return (
                <button
                  key={tag.id}
                  type="button"
                  className={clsx(
                    'flex cursor-pointer items-center rounded-6 border transition-colors duration-85 hover:text-gray-900 focus:border-blue-600',
                    isSelected
                      ? 'border-blue-600/60 bg-gray-100 text-gray-900 hover:bg-gray-200'
                      : 'border-gray-300/70 bg-gray-75 text-gray-600 hover:bg-gray-100',
                  )}
                  onClick={() => {
                    const newSelectedTagIds = isSelected
                      ? selectedTags.filter((id) => id !== tag.id)
                      : [...selectedTags, tag.id];
                    setSelectedTags(newSelectedTagIds);
                  }}
                >
                  <div
                    className="h-full min-h-28 w-12 rounded-l-4"
                    style={{
                      backgroundColor: tag.color,
                      opacity: isSelected ? 1 : 0.45,
                    }}
                  />
                  <span className="px-10 py-4 text-caption">{displayName}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-8 border-t border-t-gray-300 pt-12">
            <p className="text-caption font-semibold text-gray-700">
              <Trans>Create custom tag</Trans>
            </p>
            <div className="flex flex-wrap items-center gap-8">
              <ColorPicker value={newTagColor} onChange={(event) => setNewTagColor(event.target.value)} />
              <div className="flex items-center gap-4">
                {QUICK_COLORS.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    aria-label={swatch}
                    onClick={() => setNewTagColor(swatch)}
                    className={clsx(
                      'size-16 cursor-pointer rounded-full border-2 transition-transform duration-85 hover:scale-110',
                      newTagColor.toLowerCase() === swatch ? 'border-white ring-2 ring-blue-600' : 'border-transparent',
                    )}
                    style={{ backgroundColor: swatch }}
                  />
                ))}
              </div>
            </div>
            <div className="flex items-center gap-8">
              <div className="flex-1">
                <TextInput
                  placeholder={t`New tag name…`}
                  value={newTagName}
                  onChange={(event) => setNewTagName(event.target.value)}
                  onEnterKeyDown={() => void createTag()}
                />
              </div>
              <Button onClick={() => void createTag()} isDisabled={newTagName.trim() === '' || isCreating}>
                <Trans context="Button">Create &amp; select</Trans>
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
      <DialogFooter>
        <SaveButton onClick={submit} />
        <CloseButton onClick={hideDialog} />
      </DialogFooter>
    </Dialog>
  );
}
