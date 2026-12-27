import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { openWhatsappShare } from '../lib/whatsapp-share';
import { Button } from './ui/button';
import { Card, Field, inputClass } from './ui/form';

export function WhatsappShareDialog({
  phone,
  defaultText,
}: {
  phone?: string | null;
  defaultText: string;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(defaultText);
  const [open, setOpen] = useState(false);
  if (!phone) return null;
  return (
    <>
      <Button type="button" variant="ghost" onClick={() => setOpen(true)}>
        {t('guardians.whatsappShare')}
      </Button>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-4 md:items-center">
          <Card
            className="w-full max-w-md shadow-lg"
            title={t('whatsapp.previewTitle')}
          >
            <Field label={t('whatsapp.previewBody')}>
              <textarea
                className={inputClass}
                rows={5}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </Field>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                type="button"
                onClick={() => {
                  openWhatsappShare(phone, text);
                  setOpen(false);
                }}
              >
                {t('whatsapp.open')}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setOpen(false)}
              >
                {t('common.cancel')}
              </Button>
            </div>
          </Card>
        </div>
      ) : null}
    </>
  );
}
