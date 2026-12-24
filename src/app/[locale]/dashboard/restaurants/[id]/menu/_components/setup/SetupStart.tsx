'use client';

import { useMenuCopy } from '../kit/useMenuCopy';
import { useStudio } from '../studio/studio-context';
import { PhotoImportStatus } from '../import/PhotoImportPanel';
import { usePhotoImport, type PhotoImportResult } from '../import/usePhotoImport';

export type SetupStartChoice = 'template' | 'paste' | 'blank';

/**
 * Empty menu, first screen (spec §10): four ways in, one line each. A photo /
 * PDF of the menu the business already has (read on the server and handed to
 * the paste step for review), a ready-made template, the owner's own pasted
 * list, or an empty outline. The toolbar is hidden until the first category
 * exists; the page header stays.
 */
export function SetupStart({
  onPick,
  onPhotoRead,
}: {
  onPick: (choice: SetupStartChoice) => void;
  /** A photo / PDF was read: open the paste step with this text. */
  onPhotoRead: (result: PhotoImportResult) => void;
}) {
  const copy = useMenuCopy();
  const { restaurantId, isTr } = useStudio();
  const photo = usePhotoImport({ restaurantId, isTr, onResult: onPhotoRead });
  const reading = photo.state.phase === 'reading';
  const options: { id: SetupStartChoice | 'photo'; title: string; body: string }[] = [
    { id: 'photo', title: copy.photoImport.title, body: copy.photoImport.body },
    { id: 'template', title: copy.setup.templateTitle, body: copy.setup.templateBody },
    { id: 'paste', title: copy.setup.pasteTitle, body: copy.setup.pasteBody },
    { id: 'blank', title: copy.setup.blankTitle, body: copy.setup.blankBody },
  ];
  return (
    <section aria-labelledby="menu-setup-title" className="bz-card p-5 sm:p-6">
      <h2 id="menu-setup-title" className="pn-card-title">
        {copy.setup.startTitle}
      </h2>
      {photo.input}
      <ul role="list" className="pn-list mt-2">
        {options.map((option) => (
          <li key={option.id}>
            <button
              type="button"
              disabled={reading}
              onClick={() => {
                if (option.id === 'photo') {
                  photo.clearError();
                  photo.open();
                } else onPick(option.id);
              }}
              className="pn-list-row w-[calc(100%+24px)] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent disabled:opacity-60"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-medium text-pn-ink">{option.title}</span>
                <span className="mt-0.5 block text-[14px] leading-snug text-pn-muted">{option.body}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {photo.state.phase !== 'idle' && (
        <div className="mt-3">
          <PhotoImportStatus state={photo.state} onCancel={photo.cancel} onRetry={photo.open} onDismiss={photo.clearError} />
        </div>
      )}
      <p className="mt-4 text-[13px] leading-snug text-pn-muted">{copy.photoImport.privacy}</p>
    </section>
  );
}
